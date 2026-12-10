# ReapEat Cooking Line

A voice assistant that guides a home cook through one recipe, answers ingredient quantity questions, and remembers the current step. This repository starts the separate Twilio Voice AI Hackathon work on 2026-12-10. It currently contains the project scope and provenance.

## Prior work and new work

The existing ReapEat iOS app already has inventory, recipe matching, saved recipes and a step-by-step cooking screen. Those features and the catalog research predate this repository. See [BASELINE.md](BASELINE.md) for the recorded starting point.

The hackathon scope is a new dialogue engine, an original one-recipe demo, and a live Twilio phone adapter. The local dialogue prototype is the first milestone. A working phone call is a separate submission milestone. The App Store app can later reuse the dialogue logic without Twilio.

## Milestones

1. Build the dialogue prototype described in [KIRO-TASK.md](KIRO-TASK.md).
2. Verify trial restrictions, promo credit, costs and the external caller path.
3. Build and verify the Twilio adapter if those checks pass.
4. Document setup, demo and testing access for judges. Keep all required contest components reproducible from this repository and documented public dependencies.

Official rules: https://twilio.devpost.com/rules
