// Loads a module and all it imports once more, so that what is worked out as they load follows the model that is saved now.
// The page itself goes on. Browsers run each address only once, so every module gets a new one, and the imports in it follow.
// shortcut: browsers never let go of a module, so each change keeps about 4 MB. Reuse a model's modules if someone changes it hundreds of times.
// Resolves to the address to import. Works only while no two modules import each other.
const IMPORTS = /(?<=\bfrom ')\.\/[^']+(?=')/g;

export async function loadAfresh(text) {
  const made = new Map();
  const addressOf = (name) => {
    if (!made.has(name)) made.set(name, read(name));
    return made.get(name);
  };
  async function read(name) {
    const response = await fetch(name);
    if (!response.ok) throw new Error(`${name} did not load.`);
    return remake(await response.text(), new URL(name, document.baseURI).href);
  }
  async function remake(code, origin) {
    const names = [...new Set(code.match(IMPORTS))];
    const addresses = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await addressOf(name)])));
    const ready = code.replace(IMPORTS, (name) => addresses[name]).replaceAll('import.meta.url', JSON.stringify(origin));
    return URL.createObjectURL(new Blob([ready], { type: 'text/javascript' }));
  }
  return remake(text, document.baseURI);
}
