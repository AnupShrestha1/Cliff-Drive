// Light, air and ground colours for each kind of place.
export const THEMES = {
  coast: {
    sky: ['#2f74bd', '#8fc0e2', '#dce9ec'], fog: '#c9dde4', density: 0.0016, sun: '#fff1d6', sunI: 3.5, sunDir: [-0.55, 0.72, -0.35], amb: ['#b9d6ee', '#8c7d62', 1.35],
    rock: '#fffaf0', dirt: '#fff6e8', grass: '#f2f0c8', green: 0.42, water: ['#1d5f7a', '#4d9fae'], waterY: -84, far: 'coast', leaf: '#d9cfb4', plants: { tuft: 1, dry: 0.8, shrub: 0.4, flower: 0.05, tree: 0.05, pine: 0, bare: 0.05 },
  },
  monsoon: {
    sky: ['#6e8594', '#a4b5b9', '#ced6d3'], fog: '#b9c6c4', density: 0.0042, sun: '#f0f3ea', sunI: 1.9, sunDir: [0.4, 0.85, -0.3], amb: ['#c5d5dc', '#6d6a4c', 1.75],
    rock: '#a8877a', dirt: '#d2855c', grass: '#a8c86a', green: 0.95, water: ['#6b5a42', '#a08a68'], waterY: -90, far: 'hills', leaf: '#c4d4a8', plants: { tuft: 1.2, dry: 0.1, shrub: 1.2, flower: 0.35, tree: 1, pine: 0, bare: 0 },
  },
  gorge: {
    sky: ['#3f78b4', '#a3c1d6', '#e6dfd0'], fog: '#cfd3cf', density: 0.0019, sun: '#ffe9c4', sunI: 3.4, sunDir: [0.62, 0.58, 0.3], amb: ['#b3c8de', '#85786a', 1.25],
    rock: '#cfc8c4', dirt: '#e6dccb', grass: '#d6cf9c', green: 0.26, water: ['#3b7f86', '#8fc3bd'], waterY: -92, far: 'peaks', plants: { tuft: 0.7, dry: 0.7, shrub: 0.25, flower: 0.03, tree: 0.05, pine: 0.35, bare: 0.12 },
  },
  snow: {
    sky: ['#2b62a6', '#94bade', '#eef3f6'], fog: '#dde7ee', density: 0.0024, sun: '#fff3df', sunI: 2.5, sunDir: [-0.5, 0.55, 0.45], amb: ['#b9d0ee', '#8b8886', 1.15],
    rock: '#bdb6b6', dirt: '#c9bdb0', grass: '#fdfdff', green: 0.2, snow: 1, water: ['#4f7f92', '#a9cdd6'], waterY: -94, far: 'peaks', leaf: '#e4e4e4', plants: { tuft: 0.3, dry: 0.35, shrub: 0, flower: 0, tree: 0, pine: 0.55, bare: 0.3 },
  },
};
export const NIGHT = { sky: ['#070b18', '#111a2b', '#1c2838'], fog: '#121b28', density: 0.0068, sun: '#9db4e6', sunI: 1.15, amb: ['#5a72a6', '#2c2a2c', 1.5], sunDir: [0.3, 0.8, -0.4] };
