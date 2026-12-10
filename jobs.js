/* Meander — job listings from the "Jobs" sheet tab (PROTOTYPE on the test site).

   The tab has one header row, then one row per job:

     Position | Active | Description | Experience Label | Experience Hint | Ask Shifts | Ask Day/Night | Ask Start Date | Require 21+
     Server   | Yes    | ...
     Brewery Assistant | No | ...       <- stays in the sheet, hidden from the site

   A job is shown only when its Active cell says yes. Setting it to No hides the job without
   deleting the row, so nobody has to retype it later. (Client request, 2026-12-10: this replaced
   the earlier ACTIVE / INACTIVE divider rows.) Yes/No cells: yes, y, true, on, x, 1 = yes;
   blank = no, except "Require 21+", where blank = yes (the safe default for a taproom).

   This file does two things on every page:
     1. hides the Jobs links (menu + footer) when there are no active jobs;
     2. exposes MeanderJobs.load() -> Promise<[job]> for jobs.html.

   JOBS_GID is the published tab's gid. While it is null the data comes from the mock file
   sheet-templates-jobs.csv in this repo (same columns), so the page can be built before the tab exists.

   BAKED DATA (production). tools/bake-sheets.py writes the active jobs into every page as
   window.MEANDER_JOBS, between <!-- BAKED:jobs --> markers in <head>, in exactly the shape toJobs()
   returns. When a page carries it, THAT IS THE ONLY SOURCE: the sheet is not read in the browser at
   all. Reason (measured 2026-12-10): for a minute or more after an edit, Google's published CSV
   answers with the old and the new copy alternately, so pages that each read the sheet disagreed
   with one another and a job that had been switched off came back. With baked data every page
   shows the same thing, and a change appears at the next bake (hourly). Ben chose this on 2026-12-10.
   On the test site nothing is baked, so pages there do read the sheet and can show that flicker. */
(function () {
  var JOBS_GID = 1797687943;   // "Jobs" tab of the Meander Website sheet (created 2026-12-10)
  var MOCK_CSV = 'sheet-templates-jobs.csv';
  var KEY = 'meander-jobs-open';

  // 1. menu + footer links. The rule is inert until <html> gets the no-jobs class.
  var css = document.createElement('style');
  css.textContent = '.no-jobs a[href="jobs.html"], .no-jobs li:has(> a[href="jobs.html"]) { display: none !important; }';
  (document.head || document.documentElement).appendChild(css);
  function setOpen(open) {
    document.documentElement.classList.toggle('no-jobs', !open);
    try { sessionStorage.setItem(KEY, open ? '1' : '0'); } catch (e) {}
  }
  var baked = Array.isArray(window.MEANDER_JOBS) ? window.MEANDER_JOBS : null;
  if (baked) {
    document.documentElement.classList.toggle('no-jobs', baked.length === 0);
  } else {
    // nothing baked: apply what the last page learned, so the link does not blink while the sheet loads
    try { if (sessionStorage.getItem(KEY) === '0') document.documentElement.classList.add('no-jobs'); } catch (e) {}
  }

  function yes(v, dflt) {
    v = String(v == null ? '' : v).trim().toLowerCase();
    if (!v) return dflt;
    return ['yes', 'y', 'true', 'on', 'x', '1'].indexOf(v) !== -1;
  }
  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  function toJobs(rows) {
    var jobs = [];
    rows.forEach(function (r) {
      var pos = (r['Position'] || '').trim();
      if (!pos || !yes(r['Active'], false)) return;
      jobs.push({
        position: pos, id: slug(pos),
        description: r['Description'] || '',
        expLabel: r['Experience Label'] || 'Experience',
        expHint: r['Experience Hint'] || '',
        askShifts: yes(r['Ask Shifts'], false),
        askDayNight: yes(r['Ask Day/Night'], false),
        askStart: yes(r['Ask Start Date'], false),
        require21: yes(r['Require 21+'], true)
      });
    });
    return jobs;
  }

  function withSheet() {
    return new Promise(function (resolve, reject) {
      if (window.MeanderSheet) return resolve();
      var s = document.createElement('script');
      s.src = 'sheet.js'; s.onload = resolve; s.onerror = function () { reject(new Error('sheet.js')); };
      document.head.appendChild(s);
    });
  }

  var loading = null;
  function load() {
    if (loading) return loading;
    if (baked) return (loading = Promise.resolve(baked));   // production: baked data only, no sheet read
    loading = withSheet().then(function () {
      if (JOBS_GID != null) return MeanderSheet.fetchTab(JOBS_GID, 'Position');
      return fetch(MOCK_CSV, { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(function (t) { return MeanderSheet.parseCSV(t, 'Position'); });
    }).then(toJobs);
    return loading;
  }

  window.MeanderJobs = { load: load, toJobs: toJobs, baked: baked };
  // not baked (test site): learn the state from the sheet. On failure leave the links as they are:
  // a dead sheet must not hide an open job.
  if (!baked) load().then(function (jobs) { setOpen(jobs.length > 0); }).catch(function () {});
})();
