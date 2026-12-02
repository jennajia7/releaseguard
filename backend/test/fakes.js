// Minimal stand-ins for AWS SDK clients: record every command and answer from a handler function.
export function fakeClient(respond = () => ({})) {
  const calls = [];
  return {
    calls,
    async send(command) {
      calls.push({ name: command.constructor.name, input: command.input });
      return respond(command.constructor.name, command.input);
    },
  };
}

export function conditionalFailure() {
  const err = new Error('The conditional request failed');
  err.name = 'ConditionalCheckFailedException';
  return err;
}
