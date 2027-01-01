# Veer animated loading screen

The approved original key art (Veer viewed from behind overlooking an
abandoned settlement) is encoded locally as a 233 KB WebP. The original
image remains saved separately. No external images, video, fonts, or
network dependencies are required.

The HTML overlay has compositor-friendly independent masked movement for
the hero and tree canopy, plus a subtle camera drift, localized dark tint,
and an indeterminate animated loading bar. The hero's feet stay nearly
anchored; the image is not a full skeletal animation. It is shown
while real assets initialize, then fades immediately after the first
successful game frame. There is no minimum duration or false percentage.
Failures retain a clear retry option. Android WebView serves WebP with the
correct MIME type.

Verified with a real game asset request held temporarily in Playwright:
960x540 and 1080x486, image and three independent animations, overlay input
blocking during loading and removal once game ready. Existing gameplay/UI
logic unchanged apart from first frame and loading stage notifications.

    node scripts/test-loading-screen.cjs

No Android build is required until requested.
