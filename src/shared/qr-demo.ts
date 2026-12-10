const FINDER = (x: number, y: number) => `M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z M${x + 2} ${y + 2}h3v3h-3z`;
const MODULES = [
  [8, 0], [10, 1], [9, 3], [12, 2], [8, 5], [11, 6], [0, 8], [2, 9], [4, 8], [6, 10], [1, 11], [3, 12],
  [8, 8], [9, 9], [11, 8], [13, 9], [10, 11], [12, 12], [8, 12], [14, 8], [16, 9], [18, 8], [20, 10], [15, 11],
  [17, 12], [19, 13], [9, 14], [11, 15], [8, 17], [10, 18], [12, 20], [14, 14], [16, 15], [18, 16], [15, 18],
  [17, 19], [20, 17], [19, 20], [13, 17], [20, 14],
];
const QR_PATH = [FINDER(0, 0), FINDER(14, 0), FINDER(0, 14), ...MODULES.map(([x, y]) => `M${x} ${y}h1v1h-1z`)].join(' ');

const MARKUP = `
  <svg class="qr-demo__code" viewBox="-1 -1 23 23" aria-hidden="true"><rect x="-1" y="-1" width="23" height="23" rx="1.5" fill="#fff"/><path fill="#16141f" fill-rule="evenodd" d="${QR_PATH}"/></svg>
  <span class="qr-demo__frame"></span>
  <svg class="qr-demo__cursor" viewBox="0 0 14 20" aria-hidden="true"><path d="M1 1v15.5l4-3.6 2.8 6.3 2.6-1.1-2.8-6.2H13Z" fill="#fff" stroke="#16141f" stroke-width="1.3" stroke-linejoin="round"/></svg>
`;

export function qrDemo(): HTMLElement {
  const node = document.createElement('div');
  node.className = 'qr-demo';
  node.innerHTML = MARKUP;
  return node;
}
