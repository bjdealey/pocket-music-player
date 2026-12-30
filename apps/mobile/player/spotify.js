// In place of the site's spotify.js: the app has no Spotify. With no CLIENT_ID the page never asks
// for it, and its menu row does not show.
export const CLIENT_ID = '';
export const pageAddress = () => '';
export const ownApp = () => null;
export function useOwnApp() {}
export async function signIn() {}
export function signOut() {}
export const resume = async () => false;
export const songsOf = () => [];
export async function loadLibrary() {}
export const createFollower = () => ({ fail() {}, hear() {}, update: () => false });
export const createPlayer = async () => ({ update: () => false, unlock() {} });
