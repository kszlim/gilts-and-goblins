'use strict';

const description = document.querySelector('#path-summary');
const paths = document.querySelectorAll('button[data-path]');
const playstyles = {
  hero: [description.querySelector('h3').textContent, description.querySelector('p').textContent],
  archmage: ['Command the elements',
    'Unlock all five spells. Freeze a charging horde, mark the ground for a meteor or call down a storm. Faster cooldowns give you more chances to turn the tide.'],
  warlord: ['Field a stronger army',
    'Lead tougher, faster soldiers with lower upkeep. Put Clerics behind the front line and send Berserkers into the fray when the time is right.'],
  tycoon: ['Bankroll the defense',
    'Start with banking, loans and tax collection. Lock in interest or hedge inflation, then turn profits into stronger troops with bonuses on late Army Damage and Army Health upgrades.'],
  clickmaster: ['Take every shot yourself',
    'Give up recruitment for a tougher castle and stronger, faster clicks. Build a combo, hit crowded lanes and make each critical strike count.'],
};
for (const path of paths) {
  path.addEventListener('click', () => {
    for (const other of paths) other.setAttribute('aria-pressed', String(path === other));
    const [title, body] = playstyles[path.dataset.path];
    description.querySelector('h3').textContent = title;
    description.querySelector('p').textContent = body;
  });
}

const statusLine = document.querySelector('#build-status');
fetch('latest.json', {cache: 'no-cache'}).then(response => {
  if (!response.ok) throw new Error('Build manifest unavailable');
  return response.json();
}).then(build => {
  const date = new Date(build.date).toLocaleDateString('en', {
    month:'long', day:'numeric', year:'numeric', timeZone:'UTC',
  });
  const version = build.version ? 'Version ' + build.version : 'Latest build';
  statusLine.textContent = version + ' · ' + date;
  for (const link of document.querySelectorAll('[data-asset]')) {
    const asset = build.assets.find(candidate => candidate.name === link.dataset.asset);
    if (asset) {
      link.href = asset.url;
      if (asset.size) link.querySelector('span').append(' · ' + Math.round(asset.size / 1048576) + ' MB');
    } else {
      if (link.dataset.asset.includes('macos')) {
        document.querySelectorAll('[data-platform="macos"]').forEach(el => el.remove());
      }
      link.remove();
    }
  }
}).catch(() => {
  statusLine.textContent = 'The links below open the release page with available builds.';
});
