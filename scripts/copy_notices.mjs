import { readFileSync, writeFileSync } from 'node:fs'

const packages = ['@techstark/opencv-js', 'react', 'react-dom', 'scheduler', 'three']
const notices = packages.map(name => name + '\n\n' +
  readFileSync(new URL('../node_modules/' + name + '/LICENSE', import.meta.url), 'utf8').trim())
notices.push('Noto Sans SC (subset)\n\n' + readFileSync(new URL('../public/fonts/OFL.txt', import.meta.url), 'utf8').trim())
writeFileSync(new URL('../dist/third-party-notices.txt', import.meta.url), notices.join('\n\n') + '\n')
