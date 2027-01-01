// Review changes to this registry independently of library metadata.
export const approvedGameDestinations=Object.freeze({
 cruxle:'https://cruxle.vercel.app/',
 queens:'https://www.linkedin.com/games/queens/',
 pinpoint:'https://www.linkedin.com/games/pinpoint/',
 crossclimb:'https://www.linkedin.com/games/crossclimb/',
 tango:'https://www.linkedin.com/games/tango/',
 zip:'https://www.linkedin.com/games/zip/',
 dordle:'https://zaratustra.itch.io/dordle',
 wordle:'https://www.nytimes.com/games/wordle/index.html',
 travle:'https://travle.earth/',
 krillion:'https://krillion.io/',
 connections:'https://www.nytimes.com/games/connections',
 mini:'https://www.nytimes.com/crosswords/game/mini',
 contexto:'https://contexto.me/en/daily',
 worldle:'https://worldle.teuteuf.fr/',
 overwatchdle:'https://www.overwatchdle.net/classic',
 valdle:'https://www.valdle.gg/guessAgent',
 chessle:'https://jackli.gg/chessle/',
 loldle:'https://loldle.net/classic',
 pokedle:'https://pokedle.net/classic',
 gamedle:'https://www.gamedle.wtf/classic?lang=en',
 noillirk:'https://playdaily.org/noillirk',
 perceptle:'https://perceptle.io/',
 redactle:'https://redactle.net/',
 framed:'https://framed.wtf/',
 geoguessr:'https://www.geoguessr.com/daily-challenges',
 poople:'https://poople.io/',
});
export const pausedGames=Object.freeze({
 worldle:'Browser play is temporarily paused after a player reported a suspicious redirect. Existing scores and recording remain available.'
});
// Keep this distribution route independent of publisher web URLs.
const officialAppStores=Object.freeze({worldle:'https://apps.apple.com/us/app/worldle-guess-the-country/id6505002321'});
export function officialAppStoreFor(game){
 return game&&Object.hasOwn(officialAppStores,game.id)&&game.url===approvedGameDestinations[game.id]?officialAppStores[game.id]:null;
}
export function gameLaunchUrl(game){
 if(!game||!Object.hasOwn(approvedGameDestinations,game.id)||Object.hasOwn(pausedGames,game.id))return null;
 const approved=approvedGameDestinations[game.id];
 return game.url===approved?approved:null;
}
export const gamePauseReason=game=>gameLaunchUrl(game)?'':pausedGames[game?.id]||'This destination is awaiting security review.';
export const gameFrameSandbox='allow-scripts allow-same-origin allow-forms';
export const canLoadGameIcon=game=>!!gameLaunchUrl(game);
