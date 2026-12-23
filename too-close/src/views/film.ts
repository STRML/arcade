//  ?quality=film: the finest this game is ever drawn, for a recording that is
//  stepped and so has all the time it wants. No menu offers it and nothing
//  picks it. It is known as the page loads, since it sizes what is built then.

/** Whether this page draws for a film. */
export const isFilm = typeof location !== "undefined" && new URLSearchParams(location.search).get("quality") === "film";

/** The first for a film, the second for a player. */
export const forFilm = <Value,>(film: Value, play: Value): Value => (isFilm ? film : play);
