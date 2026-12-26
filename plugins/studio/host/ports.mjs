/** A plugin has to say beforehand which addresses the desktop may show, one by one. So this is how many apps can be open at the same time. */
export const PORTS = Array.from({ length: 16 }, (_, i) => 4680 + i * 2)
