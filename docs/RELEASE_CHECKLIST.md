# Stage 8A review

- Run cargo test --manifest-path game/Cargo.toml and bash tools/build.sh.
- Serve dist with node tools/serve.mjs dist 8080. Deploy the contents of dist at the staging application's HTTPS base. Keep the generated manifest, service worker and WASM together.
- Serve web separately to run dev/tests.html and dev/lab.html?run.
- Follow INTERACTION_GUIDE.md using touch and mouse. Check hand position walking in each direction, table placement, seating and cancellation while approaching.
- Install the built application, reload offline and check scene entry, item transfer and save recovery.
- Review physical devices and extended sessions before the broader release decision. Stage 8B requires explicit approval.

For Stage 8B, follow the Mimi and Benny walkthroughs in NPC_BEHAVIOUR_GUIDE.md. Check the request icon and dialogue controls on small screens. Test a decline, a reminder, a pause and a browser restart with an active request. Review the home frame-time outlier in PERFORMANCE_REPORT.md during device testing.

## Stage 9L staging candidate

The packaged candidate is `1.0.0+0df648309684`. The desktop regression suite passed on this package. The historical upgrade and endurance runs used the preceding build `0e6f3df372b0`. The final package adds the Follow Noah gesture adjustment. Build with `tools/build.sh` and serve the resulting `dist/` through an approved HTTPS staging host. Keep the versioned service worker and every shipped asset together. Keep developer pages and historical fixtures on an isolated validation origin.

- [x] Build and package the static release.
- [x] Pass the Rust suite and verify every landmark and indoor door in the desktop integration run.
- [x] Rerun the production browser suite on the post-gesture package.
- [x] Verify the service worker installs the full cache. Check the old build and save remain active during an incomplete update. Apply the complete update and launch with the server stopped.
- [x] Migrate a real Phase 8 save with an existing character, outfit, reward, request, and Indonesian settings.
- [x] Record the 10-, 30-, and 60-minute endurance checkpoints and note the background interruption in the performance report.
- [ ] Record physical iOS Safari and Android Chrome touch, audio, and offline behaviour. Use a clean scoped browser profile and test both modes of navigation.
- [ ] Confirm the recording candidates with English and Indonesian listeners before broader distribution.

[Measurements](PERFORMANCE_REPORT.md) · [Test scope](TEST_REPORT.md)

The staging ZIP SHA-256 is `c541b44155a367ecf302fdcf92e6ca2f25137258ee7e620dd402e8faa6b1c7aa`.
