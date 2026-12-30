// What Metro gives for an import of the built page: the number that expo-asset knows the asset by.
declare module '*.html' {
  const asset: number;
  export default asset;
}
