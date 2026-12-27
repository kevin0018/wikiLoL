// Only verified higher-resolution renditions of the same art, keyed by era and skin.
// Riot Universe identifies this as champion.image for Aatrox (1920 × 1080).
const splashes = new Map([
  ["Aatrox/0", "https://cmsassets.rgpub.io/sanity/images/dsfx7636/universe/da41f44e7ab5b24f336e8c6198e04fdb13ee5554-1920x1080.jpg?accountingTag=LoL"],
]);

export function viewerSplash(championId: string, skinNumber: string | number) {
  return splashes.get(`${championId}/${skinNumber}`);
}
