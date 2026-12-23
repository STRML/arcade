import { StreamDrawUsage, type BufferAttribute } from "three/webgpu";

//  How the lists that change in play go to the card. Three sends a list of
//  DynamicDrawUsage again, whole, for every pass of every picture, changed or
//  not. One of StreamDrawUsage goes when it is told to, and only its new part.

export const often = StreamDrawUsage;

/** Sends `count` numbers of `list` from `first` on. What an earlier picture
 *  told it and never drew still goes. */
export function sendPart(list: BufferAttribute, first: number, count: number) {
    if (list.updateRanges.length > 16) sendAll(list);
    else list.addUpdateRange(first, count);
    list.needsUpdate = true;
}
export function sendAll(list: BufferAttribute) {
    list.clearUpdateRanges();
    list.addUpdateRange(0, list.array.length);
    list.needsUpdate = true;
}

/** What was written into a ring of `most` since it was last sent. */
export function makeFresh(most: number, lists: readonly BufferAttribute[], each = 1) {
    let first = -1;
    let count = 0;
    return {
        note(place: number) {
            if (first < 0) first = place;
            count++;
        },
        send() {
            if (!count) return;
            const run = Math.min(count, most - first);
            for (const list of lists) {
                const wide = list.itemSize * each;
                if (count >= most) sendAll(list);
                else {
                    sendPart(list, first * wide, run * wide);
                    if (run < count) sendPart(list, 0, (count - run) * wide);
                }
            }
            first = -1;
            count = 0;
        },
    };
}
