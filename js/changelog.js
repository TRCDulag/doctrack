/**
 * changelog.js: the list of changes, newest first. It is shown on the README page (readme.html).
 *
 * EVERY TIME THE APP OR THE SCRIPT CHANGES, add an entry at the TOP with the new version
 * (the same number as VERSION in js/app.js and CACHE_VERSION in sw.js), the date,
 * and one plain line per change that a user would notice.
 * If the Apps Script files changed too, say so in "update", so ICTU knows to redeploy.
 */
window.CHANGELOG = [
  {
    version: '1.9.1',
    date: '2026-12-14',
    update: 'App files only. No Apps Script change.',
    changes: [
      'ICTU staff now see every ICT job order under ICT jobs, since ICTU handles them all. Other offices still see only their own section.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-12-13',
    update: 'App files and Apps Script. Add the new Ict.gs file and the changed files, set the ICT_KEY Script Property, then deploy a new version.',
    changes: [
      'You can now look up an ICTU job order in Track. Type its number, like ICTU-2026-0123, and you see its status, the date of the last update and the office.',
      'If the job order is from your own section, you also see the request details and the updates ICTU posted for the requestor.',
      'New ICT jobs menu item: the ICT job orders of your section that are still open or were finished in the last 90 days. Tap one to open it.',
      'Staff names, serials and costs of ICTU are never shown here.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-12',
    update: 'App files and Apps Script. Paste the new Code.gs, then deploy a new version.',
    changes: [
      'Time held now counts office time only: 8:00 AM to 5:00 PM, Monday to Friday. Nights, weekends and holidays are not counted. It shows in the document page, With my office, Reports and the printed routing status report.',
      'Older documents are counted the same way, because the time is worked out when it is shown.',
      'ICTU can keep the no-work days (holidays) in Admin, under Office hours and No-work days, and add the regular Philippine holidays of a year with one button.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-12',
    update: 'App files and Apps Script. Paste the new Code.gs, run setup once in the editor to approve the new permissions, then deploy a new version.',
    changes: [
      'ICTU can now back up the whole Sheet with one button, or every night by itself. The newest 30 backups are kept in a private Drive folder.',
      'ICTU can move a finished year to its own archive file. Open documents stay. Looking up an archived number says where it went.',
      'Looking up and logging documents is faster.',
      'Fixed: a Need help? message you changed after a failed send could be mistaken for the old one and dropped. The message box is also locked while sending.',
      'The Need help? button now says when the ICT app gave an odd answer, instead of saying there is no connection.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-12',
    update: 'App files and Apps Script. Paste the new Code.gs, then deploy a new version.',
    changes: [
      'Messages sent from the Need help? button now go to the ICT app that ICTU uses. You still get a job order number.',
      'Signing in is safer. After 5 wrong tries, wait 15 minutes and try again, or ask ICTU. The account unlocks by itself.',
      'If sending a help message takes too long, the app now tells you and lets you try again.',
      'Fixed a rare case where two people saving at the same moment could overwrite a line in the log.',
    ],
  },
  {
    version: '1.5.9',
    date: '2026-11-11',
    update: 'App files only. No Apps Script change.',
    changes: [
      'The app opens faster. It now opens from the copy saved on your phone or computer, instead of asking GitHub for every file each time.',
      'After you log in once, the app shows your office right away and checks your account in the background, so it waits on the server only once when it opens.',
      'The QR reader loads only when you scan, so the first screen loads less.',
      'When a new version is out, the app switches to it on its own the next time it opens.',
    ],
  },
  {
    version: '1.5.8',
    date: '2026-11-11',
    update: 'App files only. ICTU needs the ICT Inventory and PMS app on version 1.8.4 for the screenshot to arrive.',
    changes: [
      'Contact the ICT Unit can now send a screenshot with your message. On a computer, take a picture of the page, paste one with Ctrl+V, or choose a picture. On a phone, take a screenshot first and then choose it.',
    ],
  },
  {
    version: '1.5.7',
    date: '2026-11-11',
    update: 'App files only. No Apps Script change.',
    changes: [
      'The ICT helper is smaller. The name of each of the four round buttons is now joined to the left side of its circle, so no name covers another button.',
    ],
  },
  {
    version: '1.5.6',
    date: '2026-11-08',
    update: 'App files only. No Apps Script change.',
    changes: [
      'New "Need help?" button at the bottom right with the ICT helper, the same one as in the TRC HRMIS. It has FAQs about Document Tracking, a link to file an ICT Job Order, Contact Info for ICTU, and About the App.',
      'A message sent from Contact Info goes to ICTU as a job order request, so you get a JO number.',
    ],
  },
  {
    version: '1.5.5',
    date: '2026-10-31',
    update: 'App files only. No Apps Script change.',
    changes: [
      'The user guide has a new part, "Add the app to your device", with steps for office computers, Android phones and iPhones.',
      'The README button on the login page is now called "User guide".',
      'Shorter, plainer wording on My office, Track, Sent, Reports and the receive dialog. Empty lists now show one plain line.',
    ],
  },
  {
    version: '1.5.4',
    date: '2026-10-23',
    update: 'App files and Apps Script (Config.gs, Documents.gs, Setup.gs). ICTU must paste the three script files and deploy a new version. A new Sheet tab "Wrong Office Scans" is made by itself the first time it is needed (or run setup once to make it now).',
    changes: [
      'When a section scans or opens a document that was not routed to it, the document now shows a yellow note to the offices involved: which office scanned it, who, and when. The note is also kept in the Audit Trail.',
      'Scanning or opening a document that was not routed to your office now says so plainly ("Document not routed to your office") and asks you to return the document to the person who delivered it, instead of "Tracking number not found".',
      'README and the launch presentation explain what happens when the wrong office scans a document.'
    ]
  },
  {
    version: '1.5.3',
    date: '2026-10-22',
    update: 'App files only. No Apps Script or Sheet change.',
    changes: [
      'README: new part "When the internet is down": use mobile data, write the tracking number by hand when there is no printer, and use a paper routing slip when there is no internet at all, writing the real time in Remarks when you send it on.'
    ]
  },
  {
    version: '1.5.2',
    date: '2026-10-22',
    update: 'App files and Apps Script (Data.gs, Util.gs, Api.gs, Auth.gs, Admin.gs, Setup.gs). ICTU must paste the six script files and deploy a new version. No Sheet change.',
    changes: [
      'Faster: the script reads each Sheet tab once per request instead of several times, and keeps the office and list names on hand for a few minutes.',
      'Faster login: the app gets everything it needs in one trip instead of two.',
      'My office, Track and Sent show their last list at once when you come back to them, then update.',
      'Note for ICTU: a change typed by hand in the Offices or Lists tab shows in the app within 5 minutes. Changes made in the Admin screen show at once.'
    ]
  },
  {
    version: '1.5.1',
    date: '2026-10-21',
    update: 'App files and Apps Script (Admin.gs only). ICTU must paste Admin.gs and deploy a new version. No Sheet change.',
    changes: [
      'Admin: the Office list in New user now also shows every section and division from the masterlist that is not an office yet.',
      'Admin: choosing one of those adds it as a new office when you save the user, so the office matches the masterlist.',
      'Section names from the masterlist are written neatly (for example "Office of the TRC Chief"), and a name used under two divisions shows its division.'
    ]
  },
  {
    version: '1.5.0',
    date: '2026-10-21',
    update: 'App files and Apps Script (Config.gs, Admin.gs, Api.gs). ICTU must paste the three script files and deploy a new version. New optional Sheet tab "Masterlist" (HR\'s employee masterlist, pasted as is).',
    changes: [
      'Admin: when adding a user, you can pick the person from the employee masterlist. Their name, designation and office fill in for you.',
      'Admin: a username is suggested for each person, like TRCD_DelacruzKA (family name plus first and second initials). You can still change it.',
      'Admin: the form says when a person in the masterlist may already have an account.'
    ]
  },
  {
    version: '1.4.1',
    date: '2026-10-19',
    update: 'App files and Apps Script (Documents.gs; Admin.gs has a comment change only). ICTU must paste Documents.gs and deploy a new version. No Sheet change.',
    changes: [
      'After a session ends, the login screen no longer reloads every 2 minutes and wipes what you typed.',
      'Reports: "Pending now" no longer counts voided documents.',
      'Admin: the button is now just "Reset PIN", and it says the person must set up their signature and PIN again.',
      'Admin: editing a user whose office is inactive keeps their office instead of picking another one.',
      'A document can no longer be sent to an office that has only Viewer accounts, where no one could receive it.',
      'Pressing "Log" again after a slow answer no longer makes a second tracking number for the same paper.',
      'The routing status report fits the page better on phones.'
    ]
  },
  {
    version: '1.4.0',
    date: '2026-10-19',
    changes: [
      'A cleaner, calmer look on every screen. The colours, logos, steps and buttons you know are the same.',
      'On a computer, your work now sits on one white page beside the menu, so it is easier to focus on.',
      'Each document shows one clear status: yellow on the way, blue received, red returned, green completed, grey voided.',
      'The route of a document now marks where it is "Now", and returned stops show in red.',
      'If you miss a box or choose nothing, the message now shows right under that box, not only at the bottom of the screen.',
      'While a list is loading you see grey placeholder rows, and empty lists tell you what will appear there.',
      'If something cannot load, the screen says what went wrong, what to do, and gives a "Try again" button.',
      'Reports: the filters fit on one row, and the totals and numbers line up neatly.',
      'Bigger, darker small text, easier-to-tap buttons, and a clear outline for keyboard users.',
      'Long document titles now show in full instead of being cut off.'
    ],
    update: 'App files only. No Apps Script or Sheet change.'
  },
  {
    version: '1.2.1',
    date: '2026-10-15',
    changes: [
      'The README page is now picture-based: a diagram of how a document moves, numbered steps with icons, and screenshots of each screen.'
    ],
    update: 'App files only. No Apps Script change.'
  },
  {
    version: '1.2.0',
    date: '2026-10-15',
    changes: [
      'Added a README button on the login page. It opens a short guide to the app and this list of changes.',
      'Started this changelog. Every change from today on is listed here.'
    ],
    update: 'App files only. No Apps Script change.'
  }
];
