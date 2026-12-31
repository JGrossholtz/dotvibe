module.exports = () => ({
  text: `Before each step, run dotvibe run resolve RUN STEP with the run and step IDs.
Only primary directs the workflow. For self, perform the step yourself.
For create, start a native subagent and immediately run dotvibe run bind RUN INSTANCE PROVIDER SESSION with the returned instanceId and the tool's exact session ID.
For resume, reuse that provider and providerSessionId. Never silently replace a conversation.
Give each subagent its frozen instructions, shared working folder, assigned step, acceptance criteria and relevant evidence or feedback only. Even a second supervisor session must return its result to you without choosing an exit.
Wait for the result. If you cannot create, bind or resume a session, pause before any exit. Report the step, session and reason and ask how to proceed.`
})
