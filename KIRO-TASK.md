# Cooking Line — first working milestone

Work in this repository. The sibling ReapEat project is a read-only reference, especially CookingStepsScreen, the Recipe type and localPilotCatalog. Stage 4 of the ReapEat roadmap is the future iOS integration point.

1. Implement a small TypeScript dialogue engine for one original demo recipe. Use an existing original pilot recipe only if its provenance is clear and record the precise source. Keep a plain text ingredient measure and the ordered steps.
2. Maintain session state for next, back, repeat, and quantity questions. Return the updated step and an answer suitable for speech. Unknown, ambiguous and out-of-scope requests get an explicit fallback. Never invent quantities or advance the step on a question.
3. Make the dialogue usable through a local text interface first. If adding local audio is straightforward, keep it behind a speech adapter and report exactly what was tested. The text driver does not prove speech or telephony.
4. Test navigation boundaries, repeated commands, unknown amounts and independent sessions. Provide commands and a sample transcript. Keep Twilio dependencies out of the dialogue engine.
5. Plan the call spike separately: supported Twilio integration, HTTPS and WSS requirements where applicable, external caller access, budget and judging-period availability, and a path to verify one live call with the original demo recipe. Keep credentials server-side. Use no personal pantry data or voice recordings for this demo.
6. Work in the background. Leave the existing app and catalog unchanged. No paid resources, publication or remote push as part of this task.
