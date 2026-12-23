import { lendSystemRecords } from "@spawnite/engine/testing";

//  Every world a test makes lends its systems' records, as `spawnite play`'s
//  room does, so a rule that uses a record after removing its trait throws
//  here rather than finishing on the old value, as a published room does.
lendSystemRecords();

//  jsdom lays nothing out and has no ResizeObserver, which every browser has.
if (typeof window !== "undefined")
    window.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
