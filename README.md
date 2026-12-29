# Robogen Technologies

Robot rental showroom with an interactive 3D robot in the homepage hero. Deep navy, powder blue and lavender design.

Run npm ci, npm run build, npm run dev. Preview http://127.0.0.1:4173. Run npm test for generated page, navigation, contact, gallery and renderer checks.

- build.mjs generates the pages, copies the Spline helper files and bundles robot-scene.mjs with esbuild. Spline is split into dist/chunks/ and fetched on demand.
- robot-scene.mjs runs on the homepage only. It shows dist/assets/robot-poster.webp first. Selecting View in 3D loads dist/assets/robot.splinecode and swaps to the live robot once it is fully drawn. It pauses off screen, in hidden tabs and from the Pause motion button. Nothing is requested from other servers.
- If the robot scene or its face changes, recapture robot-poster.webp so the swap stays seamless.
- style-new.css is the design source, minified to dist/style.css.
- app.js (minified to dist/app.js) handles the menu, tabs, scroll reveals, card tilt and enquiry preview/copy on every page.
- mesh.js is bundled with app.js. It draws the viewport mesh once, then updates the region around the pointer. CSS handles slow drift between interactions. The hero halo and poster follow the pointer across the window, and the live robot uses Spline global events. Reduced motion limits the interaction to local lighting until Full effects is selected. Pause motion, hidden tabs and data saver stop the animation.
- server.mjs is for local preview. It compresses files and sends the headers from dist/_headers, so security-policy problems show up locally. Restart it after changing headers.
- content.mjs holds business details and approved client gallery entries.

Original robot character by aximoris under CC BY 4.0; attribution and adaptation notice retained in the footer.

Contact details and client media await owner approval. The enquiry builder copies locally and does not send or confirm bookings. Site remains private and noindex. Model requires WebGL; rental content and navigation remain usable if it fails.
