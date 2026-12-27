import { describe, expect, it } from 'vitest';
import { parseDsmlToolCalls, serializeToolResultContent } from '../src/proxy-shared.js';

describe('serializeToolResultContent', () => {
  it('passes strings through unchanged', () => {
    expect(serializeToolResultContent('hello')).toBe('hello');
    expect(serializeToolResultContent('')).toBe('');
  });
  it('JSON-stringifies non-string content', () => {
    expect(serializeToolResultContent({ a: 1 })).toBe('{"a":1}');
    expect(serializeToolResultContent(null)).toBe('null');
  });
  it('returns an empty string for undefined instead of the JS value undefined', () => {
    // JSON.stringify(undefined) returns the JS value `undefined`, not a string —
    // this must never leak an empty/malformed tool-result payload upstream.
    expect(serializeToolResultContent(undefined)).toBe('');
  });
});

describe('parseDsmlToolCalls', () => {
  const call = '<｜DSML｜invoke name="read"></｜DSML｜invoke>';
  const block = `<｜DSML｜tool_calls>${call}</｜DSML｜tool_calls>`;
  it.each([
    '```xml\n' + block + '\n```\nExplanation',
    '```xml\n' + block,
    `<｜DSML｜tool_calls><｜DSML｜invoke name="write">${'<｜DSML｜parameter name="path">X</｜DSML｜parameter>'.repeat(2)}</｜DSML｜invoke></｜DSML｜tool_calls>`,
    `Example\n${block}\nThis would read a file.`,
    `> ${block}`,
    `- > ${block}`,
    `Example\n\n    ${block}`,
    `\t${block}`,
    block.replace('name="read"', 'name="write" name="read"'),
    block.replace(call, '<｜DSML｜invoke name="write"' + call),
    block.replace('</｜DSML｜invoke>', '<｜DSML｜parameter name="a" name="b">x</｜DSML｜parameter></｜DSML｜invoke>'),
    block.replace('</｜DSML｜invoke>', '<｜DSML｜parameter name="a"<｜DSML｜parameter name="b">x</｜DSML｜parameter></｜DSML｜invoke>'),
    `${block}\n${block}`,
    `<｜DSML｜tool_calls>${call}<｜DSML｜invoke name="write"></｜DSML｜tool_calls>`,
    '<｜DSML｜tool_calls><｜DSML｜invoke name="write"><｜DSML｜parameter name="path">incomplete</｜DSML｜invoke></｜DSML｜tool_calls>',
  ])('keeps quoted or incomplete DSML as ordinary text (#%#)', text => {
    expect(parseDsmlToolCalls(text)).toBeNull();
  });

  it('parses a single invoke with a string parameter (clean fullwidth-pipe spec form)', () => {
    const text = '<｜DSML｜tool_calls><｜DSML｜invoke name="exec_command">'
      + '<｜DSML｜parameter name="cmd" string="true">ls -la</｜DSML｜parameter>'
      + '</｜DSML｜invoke></｜DSML｜tool_calls>';

    const result = parseDsmlToolCalls(text);

    expect(result).not.toBeNull();
    expect(result!.calls).toEqual([{ name: 'exec_command', args: { cmd: 'ls -la' } }]);
    expect(result!.leadingText).toBe('');
  });

  it('parses multiple parallel invokes', () => {
    const text = '<｜DSML｜tool_calls>'
      + '<｜DSML｜invoke name="read_file"><｜DSML｜parameter name="path" string="true">a.ts</｜DSML｜parameter></｜DSML｜invoke>'
      + '<｜DSML｜invoke name="read_file"><｜DSML｜parameter name="path" string="true">b.ts</｜DSML｜parameter></｜DSML｜invoke>'
      + '</｜DSML｜tool_calls>';

    const result = parseDsmlToolCalls(text);

    expect(result!.calls).toEqual([
      { name: 'read_file', args: { path: 'a.ts' } },
      { name: 'read_file', args: { path: 'b.ts' } },
    ]);
  });

  it('parses a JSON-typed (string="false") parameter', () => {
    const text = '<｜DSML｜tool_calls><｜DSML｜invoke name="update_plan">'
      + '<｜DSML｜parameter name="steps" string="false">["a","b"]</｜DSML｜parameter>'
      + '</｜DSML｜invoke></｜DSML｜tool_calls>';

    const result = parseDsmlToolCalls(text);

    expect(result!.calls[0]!.args).toEqual({ steps: ['a', 'b'] });
  });

  it('falls back to the raw string when a string="false" parameter is not valid JSON', () => {
    const text = '<｜DSML｜tool_calls><｜DSML｜invoke name="x">'
      + '<｜DSML｜parameter name="y" string="false">not json</｜DSML｜parameter>'
      + '</｜DSML｜invoke></｜DSML｜tool_calls>';

    const result = parseDsmlToolCalls(text);

    expect(result!.calls[0]!.args).toEqual({ y: 'not json' });
  });

  it('preserves a literal pipe character inside a string parameter value (shell pipe)', () => {
    const text = '<｜DSML｜tool_calls><｜DSML｜invoke name="exec_command">'
      + '<｜DSML｜parameter name="cmd" string="true">cat file.ts | sed -n \'1,10p\'</｜DSML｜parameter>'
      + '</｜DSML｜invoke></｜DSML｜tool_calls>';

    const result = parseDsmlToolCalls(text);

    expect(result!.calls[0]!.args.cmd).toBe("cat file.ts | sed -n '1,10p'");
  });

  it('matches the degraded ASCII-pipe-with-whitespace variant observed live', () => {
    const text = '< |  | DSML |  | tool_calls>'
      + '< |  | DSML |  | invoke name="exec_command">'
      + '< |  | DSML |  | parameter name="cmd" string="true">cat a.ts | sed -n \'1,5p\'</ |  | DSML |  | parameter>'
      + '</ |  | DSML |  | invoke>'
      + '</ |  | DSML |  | tool_calls>';

    const result = parseDsmlToolCalls(text);

    expect(result).not.toBeNull();
    expect(result!.calls).toEqual([{ name: 'exec_command', args: { cmd: "cat a.ts | sed -n '1,5p'" } }]);
  });

  it('preserves leading prose before the DSML block', () => {
    const text = 'Let me check that file.\n<｜DSML｜tool_calls><｜DSML｜invoke name="exec_command">'
      + '<｜DSML｜parameter name="cmd" string="true">ls</｜DSML｜parameter></｜DSML｜invoke></｜DSML｜tool_calls>';

    const result = parseDsmlToolCalls(text);

    expect(result!.leadingText).toBe('Let me check that file.');
  });

  it('returns null for plain text with no DSML markers', () => {
    expect(parseDsmlToolCalls('Here is a normal, short summary of the changes.')).toBeNull();
  });

  it('returns null for a truncated block missing the closing tag', () => {
    const text = '<｜DSML｜tool_calls><｜DSML｜invoke name="exec_command">'
      + '<｜DSML｜parameter name="cmd" string="true">ls';

    expect(parseDsmlToolCalls(text)).toBeNull();
  });
});
