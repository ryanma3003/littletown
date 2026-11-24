# Stage 8A review

- Run cargo test --manifest-path game/Cargo.toml and bash tools/build.sh.
- Serve dist with node tools/serve.mjs dist 8080. Deploy the contents of dist at the staging application's HTTPS base. Keep the generated manifest, service worker and WASM together.
- Serve web separately to run dev/tests.html and dev/lab.html?run.
- Follow INTERACTION_GUIDE.md using touch and mouse. Check hand position walking in each direction, table placement, seating and cancellation while approaching.
- Install the built application, reload offline and check scene entry, item transfer and save recovery.
- Review physical devices and extended sessions before the broader release decision. Stage 8B requires explicit approval.

For Stage 8B, follow the Mimi and Benny walkthroughs in NPC_BEHAVIOUR_GUIDE.md. Check the request icon and dialogue controls on small screens. Test a decline, a reminder, a pause and a browser restart with an active request. Review the home frame-time outlier in PERFORMANCE_REPORT.md during device testing.
