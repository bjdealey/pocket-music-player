// The page's own script, put into it word for word, before the site's first script. It makes the one
// object that goes on across a change of model, puts in what the app gave, and starts the site's
// script, and the modules it imports, from the text in the page, as blob: addresses, since the page
// has no address to fetch anything from. See spec/interfaces.md, "The page" and "The bridge".
/* global document */

// In braces, so that the site's scripts see none of these names.
{
  // iOS has Map.groupBy only from 17.4, the app runs on 16.4, and the site's library.js uses it.
  Map.groupBy ??= (items, keyOf) => {
    const groups = new Map();
    let index = 0;
    for (const item of items) {
      const key = keyOf(item, index++);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return groups;
  };

  const said = new Set();
  /** What the screen said last before `ready`, which the app hears first. */
  let atStart;
  /** Messages that came up while the app was not in front. */
  const held = [];

  // A change of model makes the site's script and every module anew. This object is what stays.
  const page = (globalThis.page = {
    /** What the app put into the page, or null in a browser. */
    fromApp: null,

    /** 'gone' while the app is not in front, and then 'waiting' until it says where the music is. */
    away: false,

    /** While the app has the drawing stop (still.js). It stays across a change of model. */
    still: false,

    /**
     * To the app. A browser has none to send to, and keeps the messages for its tests. While the
     * app is away, only `save` goes, and the answer to what the app has just asked: the rest waits.
     * So does `said` until `ready`.
     */
    post(message) {
      if (message.type === 'said' && !said.has('ready')) {
        atStart = message;
        return;
      }
      if (page.away && message.type !== 'save' && message.type !== 'drawingStopped') {
        held.push(message);
        return;
      }
      const sent = { v: 1, ...message };
      const app = globalThis.ReactNativeWebView;
      if (app?.postMessage) app.postMessage(JSON.stringify(sent));
      else (globalThis.posted ??= []).push(sent);
    },

    /** The app is in front again, and the page follows it: what waited is sent. */
    back() {
      page.away = false;
      held.splice(0).forEach((message) => page.post(message));
    },

    /** The software runs. After a failed start it is not said. */
    ready() {
      if (said.has('ready') || said.has('script')) return;
      said.add('ready');
      page.post({ type: 'ready' });
      page.afterReady?.();
      if (atStart) page.post(atStart);
    },

    /** Said once for each reason, without the error: its text could hold a song's name. */
    failed(reason) {
      if (said.has(reason)) return;
      said.add(reason);
      page.post({ type: 'failed', reason });
    },
  });

  // An error once the software runs is not one of the start.
  globalThis.addEventListener('error', () => {
    if (!said.has('ready')) page.failed('script');
  });

  // The app's settings go where the site keeps its own, before the site's first script reads them.
  // An app that has stored none gives null, and leaves the web view's own: they are all there is.
  const given = document.getElementById('from-app');
  if (given) {
    page.fromApp = JSON.parse(given.textContent);
    try {
      if (page.fromApp.site !== null) localStorage.setItem('ipod-1g', page.fromApp.site);
    } catch (error) {
      console.warn('Settings not put back:', error.message); // the site's defaults serve
    }
  }

  // The modules and the site's script are after this one in the page.
  document.addEventListener('DOMContentLoaded', () => {
    const modules = JSON.parse(document.getElementById('modules').textContent);
    const IMPORTS = /(?<=\bfrom ')\.\/[^']+(?=')/g; // the pattern of the site's afresh.js

    // Makes the address that runs `text`, and puts into each import the address of its module. A
    // module is made once in a call, and the next call makes them all anew: that is how a change of
    // model runs them again. Works only while no two modules import each other.
    globalThis.remake = (text) => {
      const made = new Map();
      const addressOf = (code) => {
        const ready = code.replace(IMPORTS, (name) => {
          if (!made.has(name)) made.set(name, addressOf(modules[name.slice(2)]));
          return made.get(name);
        });
        return URL.createObjectURL(new Blob([ready], { type: 'text/javascript' }));
      };
      return addressOf(text);
    };

    const site = document.querySelector('script[data-host]').textContent;
    return import(globalThis.remake(site)).catch((error) => {
      console.warn('The player did not start:', error.message);
      page.failed('script');
    });
  });
}
