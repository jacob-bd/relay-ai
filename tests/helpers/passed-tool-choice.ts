/** The tool choice a provider receives. Relay hides it from the SDK, which would otherwise enforce it. */
export function passedToolChoice(args: { model?: unknown }): unknown {
  const model = args.model as { doStream?: (options: unknown) => { toolChoice?: unknown } };
  model.doStream = options => options as { toolChoice?: unknown };
  return model.doStream({ tools: [{}] }).toolChoice;
}
