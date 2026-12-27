// Presentation feature extracted from app.js. Dependencies are supplied by the renderer composition scope.
import * as core from '../../../domain/index.js';

export function createLibraryViews(scope) {
  const {
    $,
    MOODS,
    REPEAT_DESCRIPTIONS,
    REPEAT_ICONS,
    REPEAT_LABELS,
    TIPS,
    state,
  } = scope;

  // Late-bound app services: the composition root fills these after all feature factories run.
  const addSingleToQueue = (...args) => scope.addSingleToQueue(...args);
  const clearQueueFromView = (...args) => scope.clearQueueFromView(...args);
  const clearRecent = (...args) => scope.clearRecent(...args);
  const eqEl = (...args) => scope.eqEl(...args);
  const fillCover = (...args) => scope.fillCover(...args);
  const focusSearch = (...args) => scope.focusSearch(...args);
  const getCurrentTrack = (...args) => scope.getCurrentTrack(...args);
  const h = (...args) => scope.h(...args);
  const icon = (...args) => scope.icon(...args);
  const isFavorite = (...args) => scope.isFavorite(...args);
  const openCurrentInBrowser = (...args) => scope.openCurrentInBrowser(...args);
  const playAll = (...args) => scope.playAll(...args);
  const playShuffledFromQueue = (...args) => scope.playShuffledFromQueue(...args);
  const queueIndexOf = (...args) => scope.queueIndexOf(...args);
  const removeFromQueue = (...args) => scope.removeFromQueue(...args);
  const setRepeatMode = (...args) => scope.setRepeatMode(...args);
  const setView = (...args) => scope.setView(...args);
  const startTrack = (...args) => scope.startTrack(...args);
  const toggleFavorite = (...args) => scope.toggleFavorite(...args);
  const togglePlay = (...args) => scope.togglePlay(...args);
  const triggerSearch = (...args) => scope.triggerSearch(...args);

  function chipButtons(queries) {
    return queries.map((query) =>
      h('button', {
        class: 'chip',
        type: 'button',
        text: query,
        title: `搜索：${query}`,
        onClick: () => triggerSearch(query),
      })
    );
  }
  function emptyState({ iconName = 'music', title, text, actions = [], chips = [] }) {
    const root = h(
      'div',
      { class: 'empty-state' },
      h('div', { class: 'empty-icon' }, icon(iconName, 30)),
      h('h2', { text: title }),
      h('p', { text })
    );
    if (actions.length) root.appendChild(h('div', { class: 'empty-actions' }, actions));
    if (chips.length) root.appendChild(h('div', { class: 'chips' }, chipButtons(chips)));
    return root;
  }
  function noticeBar({ iconName = 'alert-circle', text, actionLabel, onAction, tone = 'warn' }) {
    return h(
      'div',
      { class: `notice-bar notice-${tone}`, role: 'status' },
      icon(iconName, 16),
      h('span', { class: 'notice-text', text }),
      actionLabel
        ? h('button', { class: 'notice-action', type: 'button', text: actionLabel, onClick: onAction })
        : null
    );
  }
  function resultSectionHeader({ iconName = 'star', title, subtitle }) {
    return h(
      'div',
      { class: 'result-section-head' },
      h('span', { class: 'result-section-title' }, icon(iconName, 15), h('strong', { text: title })),
      subtitle ? h('span', { class: 'result-section-sub', text: subtitle }) : null
    );
  }
  function buildMiniTrack(track) {
    const clean = core.normalizeTrack(track);
    if (!clean) return null;
    const current = state.library.currentBvid === clean.bvid;
    const cover = h('span', { class: 'mini-cover' });
    fillCover(cover, clean.cover, 17);
    return h(
      'button',
      {
        class: `mini-track${current ? ' is-current' : ''}`,
        type: 'button',
        dataset: { bvid: clean.bvid },
        title: `播放：${clean.title}`,
        onClick: () => startTrack(clean),
      },
      cover,
      h(
        'span',
        { class: 'mini-copy' },
        h('strong', { text: clean.title }),
        h('span', { text: clean.author || 'B 站视频' })
      ),
      h('span', {
        class: 'mini-duration',
        dataset: { durationFor: clean.bvid },
        text: core.formatTime(clean.durationSeconds),
      })
    );
  }
  function buildStats(track, options = {}) {
    const children = [
      h(
        'span',
        { class: 'track-stat' },
        icon('play', 11),
        core.formatCount(track.viewCount)
      ),
    ];
    // Space-search rows don't always carry a favourite count; don't show a fake zero.
    if (!options.priority || track.favoriteCount > 0) {
      children.push(
        h(
          'span',
          { class: 'track-stat' },
          icon('heart', 11),
          core.formatCount(track.favoriteCount)
        )
      );
    }
    return h('div', { class: 'track-stats' }, children);
  }
  function buildTrackRow(trackInput, index, options = {}) {
    const track = core.normalizeTrack(trackInput);
    if (!track) return null;
    const mode = options.mode || 'search';
    const current = state.library.currentBvid === track.bvid;
    const priorityResult = Boolean(options.priority);
    const cover = h('span', { class: 'track-cover' });
    fillCover(cover, track.cover, 20);
    const main = h(
      'button',
      {
        class: 'track-main',
        type: 'button',
        title: `播放：${track.title}`,
        onClick: (event) => {
          event.currentTarget.blur();
          startTrack(track);
        },
      },
      h(
        'span',
        { class: 'track-index' },
        h('span', { class: 'num', text: String(index + 1).padStart(2, '0') }),
        eqEl()
      ),
      cover,
      h(
        'span',
        { class: 'track-copy' },
        h('span', { class: 'track-title', text: track.title }),
        h(
          'span',
          { class: 'track-author' },
          h('b', { text: track.author || 'B 站视频' }),
          priorityResult
            ? h(
                'span',
                { class: 'track-priority-tag', title: '来自优先账号' },
                icon('star', 10),
                '优先账号'
              )
            : null
        )
      )
    );
    const row = h(
      'div',
      {
        class: `track-row${current ? ' is-current' : ''}`,
        dataset: {
          bvid: track.bvid,
          rowMode: mode,
          priority: priorityResult ? 'true' : 'false',
        },
      },
      main,
      buildStats(track, { priority: priorityResult }),
      h('span', {
        class: 'track-duration',
        dataset: { durationFor: track.bvid },
        text: core.formatTime(track.durationSeconds),
      })
    );

    if (mode === 'search') {
      row.appendChild(
        h(
          'div',
          { class: 'track-actions' },
          h(
            'button',
            {
              class: 'icon-btn',
              type: 'button',
              title: '加入播放队列',
              'aria-label': '加入播放队列',
              onClick: (event) => {
                event.stopPropagation();
                addSingleToQueue(track);
              },
            },
            icon('circle-plus', 18)
          )
        )
      );
    } else if (mode === 'queue') {
      row.appendChild(
        h(
          'div',
          { class: 'track-actions' },
          h(
            'button',
            {
              class: 'icon-btn',
              type: 'button',
              title: '移出队列',
              'aria-label': '移出队列',
              onClick: (event) => {
                event.stopPropagation();
                removeFromQueue(track.bvid);
              },
            },
            icon('x', 17)
          )
        )
      );
    } else if (mode === 'favorites' && !options.readOnly) {
      row.appendChild(
        h(
          'div',
          { class: 'track-actions' },
          h(
            'button',
            {
              class: 'icon-btn is-favorite',
              type: 'button',
              title: '取消收藏',
              'aria-label': '取消收藏',
              onClick: (event) => {
                event.stopPropagation();
                toggleFavorite(track, { fromList: true });
              },
            },
            icon('heart-fill', 17)
          )
        )
      );
    }
    return row;
  }
  function buildSkeleton(count) {
    const root = h('div', { class: 'skeleton-list', 'aria-hidden': 'true' });
    for (let index = 0; index < count; index += 1) {
      root.appendChild(
        h(
          'div',
          { class: 'skeleton-row' },
          h('span', { class: 'skeleton-block sk-cover' }),
          h(
            'span',
            { class: 'sk-copy' },
            h('span', { class: 'skeleton-block sk-line', style: { width: `${42 - (index % 3) * 6}%` } }),
            h('span', { class: 'skeleton-block sk-line short' })
          ),
          h('span', { class: 'skeleton-block sk-duration' })
        )
      );
    }
    return root;
  }
  function renderDiscover() {
    const current = getCurrentTrack();
    const artTrack = current || state.library.recent[0] || null;
    const heroCover = h('div', { class: 'hero-cover' });
    fillCover(heroCover, artTrack ? artTrack.cover : '', 38, true);
    const hero = h(
      'section',
      { class: 'hero' },
      h(
        'div',
        { class: 'hero-copy' },
        h('span', { class: 'eyebrow-pill' }, icon('sparkles', 14), '你的 B 站音乐库'),
        h(
          'h2',
          {},
          '把喜欢的声音，',
          h('br'),
          h('span', { class: 'gradient-text', text: '从 B 站接进耳机。' })
        ),
        h('p', {
          text: '搜索 B 站视频，自动播放。真实网页在后台运行，登录、清晰度与会员权益都沿用你的 B 站账号。',
        }),
        h(
          'div',
          { class: 'hero-actions' },
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => focusSearch() },
            icon('search', 16),
            '搜索 B 站音乐'
          ),
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
            icon('globe', 16),
            '打开 B 站浏览器'
          )
        ),
        h(
          'div',
          { class: 'hero-tags' },
          h('span', { class: 'hero-tag' }, icon('check', 13), '自动搜索并播放'),
          h('span', { class: 'hero-tag' }, icon('check', 13), '内嵌真实网页'),
          h('span', { class: 'hero-tag' }, icon('check', 13), '登录会话持久保存')
        )
      ),
      h(
        'div',
        { class: 'hero-art', 'aria-hidden': 'true' },
        h('div', { class: 'hero-disc' }),
        heroCover,
        h(
          'div',
          { class: 'hero-playing-pill' },
          eqEl(),
          h('span', {
            text: current
              ? state.player.status === 'playing'
                ? '正在播放'
                : '继续聆听'
              : '随时开听',
          })
        )
      )
    );

    const moodGrid = h(
      'div',
      { class: 'mood-grid' },
      MOODS.map((mood, index) =>
        h(
          'button',
          {
            class: `mood-card mood-${index}`,
            type: 'button',
            dataset: { moodIndex: String(index) },
            onClick: () => triggerSearch(mood.query),
          },
          h(
            'span',
            { class: 'mood-top' },
            h('span', { class: 'mood-icon' }, icon(mood.icon, 17)),
            h('span', { class: 'mood-index', text: String(index + 1).padStart(2, '0') })
          ),
          h(
            'span',
            { class: 'mood-copy' },
            h('strong', { text: mood.title }),
            h('span', { text: mood.subtitle })
          )
        )
      )
    );

    const recentTracks = state.library.recent.slice(0, 3);
    const recentPanel = h(
      'section',
      { class: 'panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '接着上次听' }),
          h('p', { text: '最近播放的歌，会留在这里。' })
        ),
        recentTracks.length
          ? h(
              'button',
              {
                class: 'section-link',
                type: 'button',
                onClick: () => setView('recent'),
              },
              '全部记录',
              icon('chevron-right', 14)
            )
          : null
      ),
      recentTracks.length
        ? h('div', { class: 'next-list' }, recentTracks.map(buildMiniTrack))
        : h(
            'div',
            { class: 'panel-empty' },
            h('span', { class: 'panel-empty-icon' }, icon('clock', 20)),
            h(
              'span',
              {},
              '还没有播放记录。',
              h('br'),
              '搜索一首喜欢的歌，它会出现在这里。'
            )
          )
    );

    const playing = state.player.status === 'playing';
    const nowCover = h('span', { class: 'now-mini-cover' });
    fillCover(nowCover, current ? current.cover : '', 22, true);
    const nowMini = h(
      'section',
      { class: 'panel now-mini' },
      h(
        'div',
        { class: 'now-mini-top' },
        nowCover,
        h(
          'div',
          { class: 'now-mini-copy' },
          h('strong', { text: current ? current.title : '现在还没有播放' }),
          h('span', { text: current ? current.author || 'B 站视频' : '从搜索或 B 站浏览器开始' })
        ),
        h(
          'button',
          {
            class: 'icon-btn mini-play',
            type: 'button',
            dataset: { miniPlay: 'true' },
            title: playing ? '暂停' : '播放',
            'aria-label': playing ? '暂停' : '播放',
            onClick: (event) => {
              event.stopPropagation();
              togglePlay();
            },
          },
          icon(playing ? 'pause' : 'play', 16)
        )
      ),
      h(
        'div',
        { class: 'now-mini-controls' },
        h('div', { class: 'mini-progress' }, h('span', { 'data-mini-progress': 'true' })),
        h(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            onClick: () => setView('nowplaying'),
          },
          current ? '查看正在播放' : '去看看',
          icon('chevron-right', 14)
        )
      )
    );

    const tips = h(
      'section',
      { class: 'panel tip-card' },
      h('h3', { text: '怎么用' }),
      h(
        'div',
        { class: 'tip-list' },
        TIPS.map((tip, index) =>
          h(
            'div',
            { class: 'tip' },
            h('span', { class: 'tip-num', text: String(index + 1) }),
            h('p', {}, h('strong', { text: tip.title }), tip.text)
          )
        )
      )
    );

    return h(
      'div',
      { class: 'discover' },
      hero,
      h(
        'section',
        { class: 'section' },
        h(
          'div',
          { class: 'section-head' },
          h(
            'div',
            {},
            h('h2', { text: '按心情开听' }),
            h('p', { text: '点一下，就把这一刻的心情交给 B 站。' })
          )
        ),
        moodGrid
      ),
      h('div', { class: 'discover-columns' }, recentPanel, h('div', { class: 'side-stack' }, nowMini, tips))
    );
  }
  function renderNowPlaying() {
    const track = getCurrentTrack();
    if (!track) {
      return emptyState({
        iconName: 'headphones',
        title: '还没有开始播放',
        text: '搜索一首歌，或者在 B 站浏览器里打开一个视频。播放状态、进度和歌单会同步到这里。',
        actions: [
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => focusSearch() },
            icon('search', 16),
            '去搜索音乐'
          ),
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
            icon('globe', 16),
            '打开 B 站浏览器'
          ),
        ],
      });
    }

    const favorite = isFavorite(track.bvid);
    const cover = h('div', { class: 'now-cover' });
    fillCover(cover, track.cover, 44, true);
    const meta = [];
    if (track.durationSeconds) {
      meta.push(
        h(
          'span',
          { class: 'meta-chip' },
          icon('clock', 13),
          h('span', { dataset: { durationFor: track.bvid }, text: core.formatTime(track.durationSeconds) })
        )
      );
    }
    if (track.viewCount) {
      meta.push(
        h('span', { class: 'meta-chip' }, icon('play', 12), `${core.formatCount(track.viewCount)} 播放`)
      );
    }
    if (track.favoriteCount) {
      meta.push(
        h('span', { class: 'meta-chip' }, icon('heart', 12), `${core.formatCount(track.favoriteCount)} 收藏`)
      );
    }
    const year = track.publishedAt ? new Date(track.publishedAt * 1000).getFullYear() : null;
    if (year && Number.isFinite(year)) {
      meta.push(h('span', { class: 'meta-chip' }, icon('clock', 12), `${year} 年发布`));
    }

    const hero = h(
      'section',
      { class: 'now-hero' },
      track.cover
        ? h('img', { class: 'now-backdrop', src: track.cover, alt: '', draggable: 'false' })
        : null,
      cover,
      h(
        'div',
        { class: 'now-info' },
        h('p', { class: 'now-label' }, eqEl(), '正在播放'),
        h('h2', { class: 'now-title', text: track.title }),
        h('p', {
          class: 'now-author',
          text: track.author ? `UP 主 · ${track.author}` : '来自 B 站视频',
        }),
        meta.length ? h('div', { class: 'now-meta' }, meta) : null,
        h(
          'div',
          { class: 'now-actions' },
          h(
            'button',
            {
              class: 'btn btn-soft',
              type: 'button',
              'aria-pressed': favorite ? 'true' : 'false',
              onClick: () => toggleFavorite(track),
            },
            icon(favorite ? 'heart-fill' : 'heart', 16),
            favorite ? '已收藏' : '收藏'
          ),
          h(
            'button',
            {
              class: 'btn btn-primary',
              type: 'button',
              id: 'nowOpenInBrowser',
              onClick: () => openCurrentInBrowser(),
            },
            icon('monitor-play', 16),
            '查看 B 站页面'
          )
        ),
        track.description ? h('p', { class: 'now-desc', text: track.description }) : null
      )
    );

    const queue = state.library.queue;
    const index = queueIndexOf(track.bvid);
    const nextTracks = [];
    if (queue.length > 1 && index >= 0) {
      for (let step = 1; step < queue.length && nextTracks.length < 4; step += 1) {
        nextTracks.push(queue[(index + step) % queue.length]);
      }
    }
    const nextPanel = h(
      'section',
      { class: 'panel next-panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '接下来播放' }),
          h('p', { text: nextTracks.length ? '来自当前播放队列' : '播放队列' })
        ),
        h(
          'button',
          {
            class: 'section-link',
            type: 'button',
            onClick: () => setView('queue'),
          },
          '查看队列',
          icon('chevron-right', 14)
        )
      ),
      nextTracks.length
        ? h('div', { class: 'next-list' }, nextTracks.map(buildMiniTrack))
        : h('div', {
            class: 'next-empty',
            text: '队列里暂时没有更多歌曲。用顶部的搜索框再添加几首吧。',
          })
    );

    const modePanel = h(
      'section',
      { class: 'panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '播放方式' }),
          h('p', { text: `当前：${REPEAT_LABELS[state.library.repeatMode] || '列表循环'}` })
        )
      ),
      h(
        'div',
        { class: 'mode-options' },
        core.REPEAT_MODES.map((mode) =>
          h(
            'button',
            {
              class: `mode-option${state.library.repeatMode === mode ? ' is-on' : ''}`,
              type: 'button',
              onClick: () => setRepeatMode(mode),
            },
            icon(REPEAT_ICONS[mode], 18),
            h(
              'span',
              {},
              h('strong', { text: REPEAT_LABELS[mode] }),
              h('span', { text: REPEAT_DESCRIPTIONS[mode] })
            )
          )
        )
      )
    );

    return h(
      'div',
      { class: 'now-view' },
      hero,
      h('div', { class: 'now-columns' }, nextPanel, modePanel)
    );
  }
  function formatTotalDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    if (total >= 3600) {
      const hours = Math.floor(total / 3600);
      const minutes = Math.round((total % 3600) / 60);
      return `${hours} 小时 ${minutes} 分钟`;
    }
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    if (minutes === 0) return `${secs} 秒`;
    return `${minutes} 分钟`;
  }
  function renderQueueView() {
    const queue = state.library.queue;
    if (!queue.length) {
      return emptyState({
        iconName: 'list-music',
        title: '播放队列是空的',
        text: '从搜索结果里挑几首歌，或者点一首歌直接开始播放。之后你可以在这里查看、移除和切换播放顺序。',
        actions: [
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => focusSearch() },
            icon('search', 16),
            '去搜索音乐'
          ),
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
            icon('globe', 16),
            '打开 B 站浏览器'
          ),
        ],
      });
    }
    const totalSeconds = queue.reduce((sum, track) => sum + (Number(track.durationSeconds) || 0), 0);
    const head = h(
      'div',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head-copy' },
        h('p', { class: 'kicker', text: '播放队列' }),
        h('h2', { text: '接下来，都是你想听的' }),
        h('p', {
          text: `共 ${queue.length} 首${totalSeconds > 0 ? ` · 总时长约 ${formatTotalDuration(totalSeconds)}` : ''}`,
        })
      ),
      h(
        'div',
        { class: 'page-actions' },
        h(
          'button',
          {
            class: 'btn btn-soft',
            type: 'button',
            onClick: () => playShuffledFromQueue(),
          },
          icon('shuffle', 15),
          '随机播放'
        ),
        h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            id: 'clearQueueBtn',
            onClick: () => clearQueueFromView(),
          },
          icon('trash', 15),
          '清空队列'
        )
      )
    );
    const list = h(
      'div',
      { class: 'track-list' },
      queue.map((track, index) => buildTrackRow(track, index, { mode: 'queue' }))
    );
    return h('div', {}, head, list);
  }
  function renderRecentView() {
    const recent = state.library.recent;
    if (!recent.length) {
      return emptyState({
        iconName: 'clock',
        title: '最近没有播放记录',
        text: '你播放过的歌曲会按时间倒序出现在这里，最多保留最近 80 首。',
        actions: [
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => focusSearch() },
            icon('search', 16),
            '去搜索音乐'
          ),
        ],
      });
    }
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'page-head' },
        h(
          'div',
          { class: 'page-head-copy' },
          h('p', { class: 'kicker', text: '最近播放' }),
          h('h2', { text: '最近听过的歌' }),
          h('p', { text: `共 ${recent.length} 首 · 记录只保存在这台电脑上` })
        ),
        h(
          'div',
          { class: 'page-actions' },
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => playAll(recent) },
            icon('play', 14),
            '播放全部'
          ),
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onClick: () => clearRecent() },
            icon('trash', 15),
            '清空记录'
          )
        )
      ),
      h(
        'div',
        { class: 'track-list track-list--no-actions' },
        recent.map((track, index) => buildTrackRow(track, index, { mode: 'recent' }))
      )
    );
  }

  return {
    chipButtons,
    emptyState,
    noticeBar,
    resultSectionHeader,
    buildMiniTrack,
    buildStats,
    buildTrackRow,
    buildSkeleton,
    renderDiscover,
    renderNowPlaying,
    formatTotalDuration,
    renderQueueView,
    renderRecentView,
  };
}
