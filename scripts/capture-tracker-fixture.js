/**
 * Paste into Tar Heel Tracker console with context = TargetContent.
 * Prerequisites: View All + Expand All.
 *
 * Saves a downloadable .txt fixture automatically (and copies it if possible).
 */
(() => {
  const text = (document.body?.innerText || '').replace(/\u00a0/g, ' ').trim();
  const meta = {
    href: location.href,
    frame: window === top ? 'top' : 'iframe',
    frameName: window.name || '',
    capturedAt: new Date().toISOString(),
    chars: text.length,
    hasNotSatisfied: /\bNOT SATISFIED\b/i.test(text) || /\bNot Satisfied\b/i.test(text),
    hasViewAll: /\bView All\b/i.test(text),
  };

  if (meta.frame !== 'iframe' || meta.frameName !== 'TargetContent') {
    console.warn('%cWrong frame. Switch Console context to TargetContent and run again.', 'color:#b91c1c;font-weight:bold');
    console.warn(meta);
    return meta;
  }
  if (!meta.hasNotSatisfied || meta.chars < 5000) {
    console.warn('%cTracker looks collapsed/empty. Click View All + Expand All, then run again.', 'color:#b45309;font-weight:bold');
    console.warn(meta);
  }

  const bundle = [
    `<!-- thr-tracker-fixture ${JSON.stringify(meta)} -->`,
    text,
  ].join('\n');

  const filename = `thr-tracker-fixture-${meta.capturedAt.replace(/[:.]/g, '-')}.txt`;
  const blob = new Blob([bundle], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  try {
    copy(bundle);
  } catch (_) { /* download is enough */ }

  console.clear();
  console.log('%cTHR tracker fixture captured', 'font-weight:bold;font-size:14px');
  console.log(meta);
  console.log(`%cDownloading ${filename}`, 'color:green;font-weight:bold');
  console.log(`Move it to: fixtures/tracker/latest.txt`);
  console.log(`Then run: node scripts/test-tracker-pipeline.mjs fixtures/tracker/latest.txt`);

  return meta;
})();
