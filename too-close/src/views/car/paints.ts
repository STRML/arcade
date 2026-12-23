/** Each seat's paint, strong enough to tell apart in dust. */
export const paints = [
    //  Computer drivers start at the third.
    "#dd2a1b",
    "#ff8420",
    "#2475ea",
    "#f5c211",
    "#13ab93",
    "#eae6dc",
    "#8445de",
    "#93c91f",
    "#ff7fb0",
    "#39c8f2",
    "#8a4b22",
    "#3d3f45",
] as const;

export const readPaint = (paint: number) =>
    paints[((paint % paints.length) + paints.length) % paints.length] ?? paints[0];
