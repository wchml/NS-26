{
  const musicPanel = document.querySelector('#music');
  const playerContainer = musicPanel.querySelector('.music-player');

  musicPanel.addEventListener('toggle', () => {
    if (!musicPanel.open) {
      playerContainer.replaceChildren();
      return;
    }

    const player = document.createElement('iframe');
    player.title = 'Last Christmas — приглушённая версия';
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.allowFullscreen = true;
    player.src = 'https://www.youtube-nocookie.com/embed/BqnaK-LUa1A?playsinline=1&loop=1&playlist=BqnaK-LUa1A';
    playerContainer.replaceChildren(player);
  });
}
