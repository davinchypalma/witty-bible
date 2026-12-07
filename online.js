// Witty Bible: where the NIV, NKJV and NLT come from. These three are copyrighted: the app holds none of their words.
// It asks the Witty Bible text server (server/worker.js, on Cloudflare) for the chapter being read; the server holds
// the API.Bible key and asks API.Bible. The app has no key, and nobody types one.
//
// The server's address is written here, in desktop/guard.js and in the Android app's Checks.java (test/security.mjs
// checks that the three agree); the web app's policy allows it and nothing else (tools/build_app.py).
export const TEXT_HOST = 'witty-bible-text.davinchypalma.workers.dev';
export const ONLINE = ['NIV', 'NKJV', 'NLT'];
export const API_BIBLE = 'https://api.bible/';

// API.Bible's terms (section 7, appendix B): each Bible's copyright line, and a link to its publisher. The line
// API.Bible sends with each chapter replaces the one written here.
export const RIGHTS = {
  NIV: {
    holder: 'Biblica, Inc.', site: 'https://www.biblica.com/',
    line: 'The Holy Bible, New International Version® NIV® Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.® Used by permission. All rights reserved worldwide.'
  },
  NKJV: {
    holder: 'Thomas Nelson (HarperCollins Christian Publishing)', site: 'https://www.harpercollinschristian.com/',
    line: 'New King James Version®, Copyright © 1982, Thomas Nelson. All rights reserved.'
  },
  NLT: {
    holder: 'Tyndale House Foundation', site: 'https://www.tyndale.com/',
    line: 'Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. Used by permission of Tyndale House Publishers. All rights reserved.'
  }
};
