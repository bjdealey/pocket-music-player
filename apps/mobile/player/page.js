// The page's own script, put into it word for word. The page has no address to fetch anything from,
// so this starts the site's script, and the modules it imports, from the text in the page, as blob:
// addresses. See spec/interfaces.md, "The page".
/* global document */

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

const modules = JSON.parse(document.getElementById('modules').textContent);
const IMPORTS = /(?<=\bfrom ')\.\/[^']+(?=')/g; // the pattern of the site's afresh.js

// Makes the address that runs `text`, and puts into each import the address of its module. A module
// is made once in a call, and the next call makes them all anew: that is how a change of model runs
// them again. Works only while no two modules import each other.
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

await import(globalThis.remake(document.querySelector('script[data-host]').textContent));
