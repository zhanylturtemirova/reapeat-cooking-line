# ReapEat Cooking Line

A hands-free cooking assistant for the Twilio Voice AI Hackathon. It guides a home cook through one recipe, answers ingredient quantity questions, and remembers the current step. The standalone prototype and its original demo recipe live in this repository.

## Run locally

Use Node.js 22.18 or newer.

```sh
npm ci
npm run typecheck
npm test
npm run cli
```

In the CLI, try `next`, `how much garlic?`, `repeat`, and `goodbye`. On macOS, `npm run cli -- --say` adds spoken replies. Run `npm run demo:relay` to replay the same conversation over a local WebSocket. The replay uses simulated Conversation Relay messages.

## Prior work and new work

The existing ReapEat iOS app already has inventory, recipe matching, saved recipes and a step-by-step cooking screen. Those features and the catalog research predate this repository. See [BASELINE.md](BASELINE.md) for the recorded starting point.

The hackathon scope is a new dialogue engine, an original one-recipe demo, and a live Twilio phone adapter. The local dialogue prototype is the first milestone. A working phone call is a separate submission milestone. The App Store app can later reuse the dialogue logic without Twilio.

## Hackathon submission status

- **Ready locally:** TypeScript dialogue engine, CLI, single original recipe, localhost Relay adapter, and automated tests. See [integration notes and demo script](docs/INTEGRATION-AND-DEMO.md).
- **Before publishing a live demo:** complete the [Twilio call plan](docs/TWILIO-SPIKE-PLAN.md), including request signature verification before exposing the adapter, and verify an interactive external call to the actual hosted agent.
- **For judging:** add the tested phone number or outbound call instructions, the public YouTube demo link (under three minutes), and an English project description to Devpost. Keep access available through judging. Update this README with the tested setup and expected conversation once the live call works.

This repository is licensed under [MIT](LICENSE). Keep Twilio credentials and real call logs outside the repository.

Official rules: https://twilio.devpost.com/rules
