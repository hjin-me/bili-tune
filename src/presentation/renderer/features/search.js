// Presentation feature extracted from app.js. Dependencies are supplied by the renderer composition scope.
import * as core from '../../../domain/index.js';

export function createSearchFeature(scope) {
  const {
    $,
    DURATION_OPTIONS,
    PRESET_QUERIES,
    SORT_OPTIONS,
    api,
    els,
    scrollPositions,
    state,
    ui,
  } = scope;

  let searchSequence = 0;

  // Late-bound app services: the composition root fills these after all feature factories run.
  const addTracksToQueue = (...args) => scope.addTracksToQueue(...args);
  const buildSkeleton = (...args) => scope.buildSkeleton(...args);
  const buildTrackRow = (...args) => scope.buildTrackRow(...args);
  const emptyState = (...args) => scope.emptyState(...args);
  const enabledPriorityAccounts = (...args) => scope.enabledPriorityAccounts(...args);
  const getCurrentTrack = (...args) => scope.getCurrentTrack(...args);
  const h = (...args) => scope.h(...args);
  const icon = (...args) => scope.icon(...args);
  const noticeBar = (...args) => scope.noticeBar(...args);
  const openBrowserLogin = (...args) => scope.openBrowserLogin(...args);
  const playAll = (...args) => scope.playAll(...args);
  const recordPrioritySearchUsage = (...args) => scope.recordPrioritySearchUsage(...args);
  const rememberSearch = (...args) => scope.rememberSearch(...args);
  const renderViewContent = (...args) => scope.renderViewContent(...args);
  const resultSectionHeader = (...args) => scope.resultSectionHeader(...args);
  const setView = (...args) => scope.setView(...args);
  const showToast = (...args) => scope.showToast(...args);
  const updateDurationLabels = (...args) => scope.updateDurationLabels(...args);
  const updateHeader = (...args) => scope.updateHeader(...args);
  const updateNav = (...args) => scope.updateNav(...args);
  const useGlobalSearchMode = (...args) => scope.useGlobalSearchMode(...args);

  function selectControl(options, value, label, onChange) {
    const select = h(
      'select',
      { 'aria-label': label, onChange: (event) => onChange(event.target.value) },
      options.map(([optionValue, text]) => h('option', { value: optionValue, text }))
    );
    select.value = value;
    return h('span', { class: 'select-wrap' }, select, h('span', { class: 'select-chevron' }, icon('chevron-down', 15)));
  }
  function searchSummaryText() {
    const search = state.search;
    if (search.error && !search.items.length) return '这次搜索没有完成';
    if (!search.items.length) {
      return search.priorityOnly ? '优先账号内没有匹配的视频' : '没有找到匹配的视频';
    }
    const priorityCount = search.priorityItems.length;
    if (search.priorityOnly) {
      return `来自优先账号的 ${priorityCount} 条匹配视频 · 最多展示 ${core.PRIORITY_DISPLAY_LIMIT} 条`;
    }
    if (search.priorityRequested > 0) {
      const globalPart =
        search.globalError && search.page === 0
          ? '全站结果待重试'
          : `全站约 ${core.formatCount(search.total)} 条`;
      return `优先账号展示 ${priorityCount} 条 · ${globalPart} · 已加载 ${search.items.length} 条`;
    }
    return `找到约 ${core.formatCount(search.total || search.items.length)} 条相关视频 · 已加载 ${search.items.length} 条`;
  }
  function searchFilterNote() {
    const search = state.search;
    if (search.loadingMore) return '正在加载下一页…';
    if (search.priorityOnly) return '仅优先账号';
    if (search.globalError && search.page === 0) return '全站结果待重试';
    const pages = `第 ${Math.max(1, search.page)} / ${search.totalPages} 页`;
    return search.priorityRequested > 0 ? `全站 · ${pages}` : pages;
  }
  function buildSearchNotices(options = {}) {
    const search = state.search;
    const notices = [];
    if (
      search.hasSearched &&
      !search.loading &&
      search.priorityVersion !== ui.priorityVersion
    ) {
      notices.push(
        noticeBar({
          iconName: 'sparkles',
          tone: 'info',
          text: '优先账号设置已更新，当前结果仍按旧设置显示。',
          actionLabel: '用新设置重新搜索',
          onAction: () => runSearch({ reset: true, remember: false }),
        })
      );
    }
    if (
      !options.skipPriorityErrors &&
      search.priorityRequested > 0 &&
      search.priorityErrors.length > 0
    ) {
      const loginError = search.priorityErrors.some((error) => error.code === 'LOGIN_REQUIRED');
      if (loginError) {
        notices.push(
          noticeBar({
            iconName: 'lock',
            tone: 'warn',
            text: search.priorityOnly
              ? '账号内搜索需要先登录 B 站。'
              : '账号内搜索需要先登录 B 站，本次先为你展示全站结果。',
            actionLabel: '去登录 B 站',
            onAction: () => openBrowserLogin(),
          })
        );
      } else {
        const rateLimited = search.priorityErrors.some(
          (error) =>
            error.code === 'PRIORITY_RATE_LIMITED' || error.code === 'PRIORITY_UNAVAILABLE'
        );
        notices.push(
          noticeBar({
            iconName: 'alert-circle',
            tone: 'warn',
            text: rateLimited
              ? '账号内搜索暂时受限，部分或全部优先账号未完成搜索。'
              : `有 ${search.priorityErrors.length} 个优先账号搜索未完成，已展示其余结果。`,
            actionLabel: '重新搜索',
            onAction: () => runSearch({ reset: true, remember: false }),
          })
        );
      }
    }
    if (search.globalError && search.items.length > 0) {
      notices.push(
        noticeBar({
          iconName: 'alert-circle',
          tone: 'warn',
          text: '全站结果请求失败，当前仅展示优先账号的结果。',
          actionLabel: '重试全站',
          onAction: () => runSearch({ reset: true, remember: false }),
        })
      );
    }
    return notices;
  }
  function renderSearchView() {
    const search = state.search;
    const root = h('div', {});

    if (!search.hasSearched && !search.loading && !search.error) {
      const suggestions = state.library.searchHistory.length
        ? state.library.searchHistory.slice(0, 8)
        : PRESET_QUERIES;
      root.appendChild(
        emptyState({
          iconName: 'search',
          title: '想听什么？',
          text:
            state.library.searchHistory.length > 0
              ? '从上次的搜索继续，或者在上方输入新的歌曲、歌手或视频关键词。'
              : '在上方输入歌名、歌手或视频关键词。BiliTune 会在 B 站搜索，并用内嵌浏览器自动播放你选的视频。',
          actions: [
            h(
              'button',
              { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
              icon('globe', 16),
              '打开 B 站浏览器'
            ),
          ],
          chips: suggestions,
        })
      );
      return root;
    }

    if (search.loading && !search.items.length) {
      root.appendChild(
        h(
          'div',
          { class: 'search-skeleton-head' },
          h('p', { class: 'kicker', text: '正在搜索' }),
          h('h2', {
            text: search.priorityOnly
              ? `正在优先账号里查找“${search.query}”…`
              : search.priorityRequested > 0
                ? `正在优先账号和 B 站中查找“${search.query}”…`
                : `正在为“${search.query}”翻找 B 站…`,
          }),
          h('span', {
            class: 'skeleton-block',
            style: { width: '38%', height: '11px', marginTop: '12px' },
          })
        )
      );
      root.appendChild(buildSkeleton(6));
      return root;
    }

    const head = h(
      'div',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head-copy' },
        h('p', { class: 'kicker', text: '搜索结果' }),
        h('h2', {}, '“', h('span', { class: 'search-query-mark', text: search.query }), '”'),
        h('p', { text: searchSummaryText() })
      ),
      search.items.length
        ? h(
            'div',
            { class: 'page-actions' },
            h(
              'button',
              {
                class: 'btn btn-primary',
                type: 'button',
                onClick: () => playAll(search.items),
              },
              icon('play', 14),
              '播放全部'
            ),
            h(
              'button',
              {
                class: 'btn btn-soft',
                type: 'button',
                onClick: () => addTracksToQueue(search.items),
              },
              icon('circle-plus', 15),
              '加入队列'
            )
          )
        : null
    );
    root.appendChild(head);

    if (search.error && !search.items.length) {
      const errorActions = [
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            onClick: () => runSearch({ reset: true, remember: false }),
          },
          icon('refresh', 15),
          '重新搜索'
        ),
      ];
      if (search.error.code === 'LOGIN_REQUIRED') {
        errorActions.push(
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => openBrowserLogin() },
            icon('login', 16),
            '去登录 B 站'
          )
        );
      }
      if (search.priorityRequested > 0) {
        errorActions.push(
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onClick: () => setView('accounts') },
            icon('star', 15),
            '管理优先账号'
          )
        );
      } else if (search.error.code !== 'LOGIN_REQUIRED') {
        errorActions.push(
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
            icon('globe', 16),
            '打开 B 站浏览器'
          )
        );
      }
      root.appendChild(
        emptyState({
          iconName: 'alert-circle',
          title: '这次搜索没有成功',
          text: search.error.message || '可能是网络波动或 B 站暂时限制了请求，请稍后重试。',
          actions: errorActions,
        })
      );
      return root;
    }

    const filterBar = h(
      'div',
      { class: 'filter-bar' },
      selectControl(SORT_OPTIONS, search.order, '排序方式', (value) => {
        if (value === state.search.order) return;
        state.search.order = value;
        runSearch({ reset: true, remember: false });
      }),
      selectControl(DURATION_OPTIONS, search.duration, '视频时长', (value) => {
        if (value === state.search.duration) return;
        state.search.duration = value;
        runSearch({ reset: true, remember: false });
      }),
      h('span', {
        class: 'filter-note',
        text: searchFilterNote(),
      })
    );
    root.appendChild(filterBar);
    const skipPriorityNotice =
      search.priorityOnly &&
      !search.items.length &&
      search.priorityErrors.length > 0;
    for (const notice of buildSearchNotices({ skipPriorityErrors: skipPriorityNotice })) {
      root.appendChild(notice);
    }

    if (!search.items.length) {
      if (search.priorityOnly) {
        const loginError = search.priorityErrors.some(
          (error) => error.code === 'LOGIN_REQUIRED'
        );
        const firstError = search.priorityErrors[0];
        const actions = [];
        if (loginError) {
          actions.push(
            h(
              'button',
              {
                class: 'btn btn-primary',
                type: 'button',
                onClick: () => openBrowserLogin(),
              },
              icon('login', 16),
              '去登录 B 站'
            )
          );
        } else {
          actions.push(
            h(
              'button',
              {
                class: 'btn btn-primary',
                type: 'button',
                onClick: () => runSearch({ reset: true, remember: false }),
              },
              icon('refresh', 15),
              '重新搜索'
            )
          );
        }
        actions.push(
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => useGlobalSearchMode() },
            icon('search', 15),
            '改为全站优先'
          ),
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onClick: () => setView('accounts') },
            icon('star', 15),
            '管理优先账号'
          )
        );
        root.appendChild(
          emptyState({
            iconName: loginError ? 'lock' : firstError ? 'alert-circle' : 'star',
            title: loginError
              ? '优先账号搜索需要登录 B 站'
              : firstError
                ? '优先账号搜索未完成'
                : '优先账号里没有匹配的视频',
            text: loginError
              ? '登录后，才能只在指定账号的投稿里搜索。'
              : firstError
                ? firstError.message || 'B 站暂时限制了账号内搜索，请稍后重试。'
                : `已查询 ${search.prioritySearched} 个账号，没有找到与“${search.query}”匹配的视频。可以换个关键词，或改为全站搜索。`,
            actions,
          })
        );
        return root;
      }
      const hasFilter = search.order !== 'totalrank' || search.duration !== 'all';
      const actions = [
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            onClick: () => {
              if (hasFilter) {
                state.search.order = 'totalrank';
                state.search.duration = 'all';
              }
              runSearch({ reset: true, remember: false });
            },
          },
          icon('refresh', 15),
          hasFilter ? '清除筛选再试' : '重新搜索'
        ),
        h(
          'button',
          { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
          icon('globe', 16),
          '打开 B 站浏览器'
        ),
      ];
      root.appendChild(
        emptyState({
          iconName: 'search',
          title: '没有找到匹配的视频',
          text: '换一个更短的关键词，或者去掉排序和时长筛选再试一次。也可以直接去 B 站浏览器里搜索。',
          actions,
          chips: PRESET_QUERIES.slice(0, 4),
        })
      );
      return root;
    }

    const priorityItems = search.priorityItems;
    const priorityIds = new Set(priorityItems.map((track) => track.bvid));
    const globalItems = search.items.filter((track) => !priorityIds.has(track.bvid));
    const priorityRequested = search.priorityRequested > 0;
    let rowIndex = 0;
    if (priorityItems.length) {
      root.appendChild(
        resultSectionHeader({
          iconName: 'star',
          title: '来自优先账号',
          subtitle: `${priorityItems.length} 条 · 已查询 ${search.prioritySearched} 个账号`,
        })
      );
      const list = h('div', { class: 'track-list priority-result-list' });
      for (const track of priorityItems) {
        const row = buildTrackRow(track, rowIndex, { mode: 'search', priority: true });
        if (!row) continue;
        list.appendChild(row);
        rowIndex += 1;
      }
      root.appendChild(list);
    }

    if (!search.priorityOnly && globalItems.length) {
      if (priorityRequested) {
        if (priorityItems.length) {
          root.appendChild(
            resultSectionHeader({
              iconName: 'globe',
              title: '全站结果',
              subtitle: `约 ${core.formatCount(search.total)} 条相关视频`,
            })
          );
        } else if (!search.priorityErrors.length) {
          root.appendChild(
            h(
              'div',
              { class: 'priority-empty-note' },
              icon('star', 14),
              h('span', { text: '优先账号里没有匹配的视频，以下为全站结果。' })
            )
          );
        }
      }
      const list = h('div', { class: 'track-list' });
      for (const track of globalItems) {
        const row = buildTrackRow(track, rowIndex, { mode: 'search' });
        if (!row) continue;
        list.appendChild(row);
        rowIndex += 1;
      }
      root.appendChild(list);
    }
    if (search.error) {
      root.appendChild(
        h('div', { class: 'inline-error' }, icon('alert-circle', 15), search.error.message || '加载更多失败')
      );
    }
    if (search.priorityOnly) {
      root.appendChild(
        h(
          'div',
          { class: 'load-more-wrap' },
          h('span', {
            class: 'filter-note',
            text: `优先账号内搜索 · 最多展示 ${core.PRIORITY_DISPLAY_LIMIT} 条匹配`,
          })
        )
      );
    } else if (search.page < search.totalPages) {
      root.appendChild(
        h(
          'div',
          { class: 'load-more-wrap' },
          h(
            'button',
            {
              class: 'btn btn-soft',
              type: 'button',
              disabled: search.loadingMore,
              onClick: () => loadMoreSearch(),
            },
            icon(search.loadingMore ? 'loader' : 'chevron-down', 16, search.loadingMore ? 'spin' : ''),
            search.loadingMore
              ? '正在加载…'
              : search.globalError && search.page === 0
                ? '重试全站结果'
                : priorityRequested
                  ? '加载更多全站结果'
                  : '加载更多'
          )
        )
      );
    } else {
      root.appendChild(
        h('div', { class: 'load-more-wrap' }, h('span', { class: 'filter-note', text: '已经到底啦' }))
      );
    }
    return root;
  }
  function updateDurationLabelsForCurrent() {
    const track = getCurrentTrack();
    if (track && state.player.bvid === track.bvid && state.player.duration > 0) {
      updateDurationLabels(track.bvid, state.player.duration);
    }
  }
  function updateRowStates() {
    const currentId = state.library.currentBvid;
    els.musicView.querySelectorAll('.track-row').forEach((row) => {
      row.classList.toggle('is-current', row.dataset.bvid === currentId);
    });
    els.musicView.querySelectorAll('.mini-track').forEach((row) => {
      row.classList.toggle('is-current', row.dataset.bvid === currentId);
    });
  }
  function updateSearchClear() {
    els.searchClear.hidden = els.searchInput.value.length === 0;
  }
  function focusSearch() {
    if (state.view === 'browser') setView('search', { deferRender: false });
    els.searchInput.focus();
    els.searchInput.select();
  }
  function triggerSearch(query) {
    const value = core.cleanString(query, 80);
    if (!value) return;
    els.searchInput.value = value;
    updateSearchClear();
    runSearch({ reset: true, query: value, remember: true });
  }
  async function runSearch(options = {}) {
    const reset = options.reset !== false;
    const query = core.cleanString(
      options.query !== undefined ? options.query : state.search.query,
      80
    );
    if (!query) {
      showToast('输入歌曲名、歌手或视频关键词再搜索', { tone: 'info' });
      focusSearch();
      return;
    }
    if (!reset && (state.search.loading || state.search.loadingMore)) return;
    if (!reset && state.search.priorityOnly) return;

    const sequence = ++searchSequence;
    const order = state.search.order;
    const duration = state.search.duration;

    if (reset) {
      const accounts = enabledPriorityAccounts();
      const priorityOnly =
        accounts.length > 0 && state.library.prioritySearchMode === 'only';
      state.search.query = query;
      state.search.items = [];
      state.search.priorityItems = [];
      state.search.priorityErrors = [];
      state.search.prioritySearched = 0;
      state.search.priorityRequested = accounts.length;
      state.search.priorityOnly = priorityOnly;
      state.search.priorityVersion = ui.priorityVersion;
      state.search.globalError = null;
      state.search.page = 0;
      state.search.total = 0;
      state.search.totalPages = 1;
      state.search.error = null;
      state.search.hasSearched = true;
      state.search.loading = true;
      state.search.loadingMore = false;
      if (options.remember !== false) rememberSearch(query);
      if (state.view !== 'search') setView('search', { deferRender: true });
      scrollPositions.search = 0;
      renderViewContent(0);
      updateHeader();
      updateNav();

      const toClientError = (error) => ({
        message: error && error.message ? error.message : '请求失败，请稍后重试。',
        code: (error && error.code) || 'ERROR',
      });
      const globalPromise = priorityOnly
        ? Promise.resolve(null)
        : api
            .search({ keyword: query, page: 1, order, duration })
            .then((data) => ({ ok: true, data }))
            .catch((error) => ({ ok: false, error: toClientError(error) }));
      const priorityPromise = accounts.length
        ? api
            .searchPriorityAccounts({
              keyword: query,
              accounts: accounts.map((account) => ({ mid: account.mid, name: account.name })),
              order,
              duration,
              page: 1,
              pageSize: 20,
            })
            .then((data) => ({ ok: true, data }))
            .catch((error) => ({ ok: false, error: toClientError(error) }))
        : Promise.resolve(null);
      const [globalRes, priorityRes] = await Promise.all([globalPromise, priorityPromise]);
      if (sequence !== searchSequence) return;

      let priorityItems = [];
      let priorityCandidates = [];
      let priorityErrors = [];
      let prioritySearched = 0;
      let priorityOrigins = {};
      let priorityMatches = {};
      if (priorityRes) {
        if (priorityRes.ok) {
          priorityCandidates = core.uniqueTracks(priorityRes.data && priorityRes.data.items);
          priorityItems =
            order === 'totalrank'
              ? core
                  .rankTracksByWeightedScore(
                    priorityCandidates,
                    query,
                    core.PRIORITY_ACCOUNT_RANK_WEIGHTS
                  )
                  .slice(0, core.PRIORITY_DISPLAY_LIMIT)
              : core
                  .rankPriorityCandidates(priorityCandidates, query, order)
                  .slice(0, core.PRIORITY_DISPLAY_LIMIT);
          const rawOrigins = priorityRes.data && priorityRes.data.origins;
          if (rawOrigins && typeof rawOrigins === 'object') {
            for (const track of priorityCandidates) {
              if (Object.prototype.hasOwnProperty.call(rawOrigins, track.bvid)) {
                priorityOrigins[track.bvid] = String(rawOrigins[track.bvid]);
              }
            }
          }
          priorityMatches =
            priorityRes.data &&
            priorityRes.data.matches &&
            typeof priorityRes.data.matches === 'object'
              ? priorityRes.data.matches
              : {};
          priorityErrors = Array.isArray(priorityRes.data && priorityRes.data.errors)
            ? priorityRes.data.errors
            : [];
          prioritySearched = Math.max(
            0,
            Number(priorityRes.data && priorityRes.data.searched) || 0
          );
        } else {
          priorityErrors = accounts.map((account) => ({
            mid: account.mid,
            name: account.name,
            code: priorityRes.error.code,
            message: priorityRes.error.message,
          }));
        }
      }
      state.search.priorityItems = priorityItems;
      state.search.priorityErrors = priorityErrors;
      state.search.prioritySearched = prioritySearched;

      let globalItems = [];
      let globalError = null;
      if (!priorityOnly && globalRes) {
        if (globalRes.ok) {
          const result = globalRes.data || {};
          globalItems = core.uniqueTracks(result.items);
          if (order === 'totalrank') {
            globalItems = core.rankTracksByWeightedScore(globalItems, query);
          }
          state.search.page = Math.max(1, Number(result.page) || 1);
          state.search.total = Math.max(
            0,
            Number(result.total) || globalItems.length
          );
          state.search.totalPages = Math.max(1, Number(result.totalPages) || 1);
          state.search.query = result.keyword || query;
        } else {
          globalError = {
            message: globalRes.error.message || '全站搜索失败，请稍后重试。',
            code: globalRes.error.code || 'SEARCH_ERROR',
          };
          state.search.page = 0;
          state.search.total = 0;
          state.search.totalPages = 1;
        }
      } else {
        state.search.page = 0;
        state.search.total = 0;
        state.search.totalPages = 1;
      }
      const priorityIds = new Set(priorityItems.map((track) => track.bvid));
      state.search.items = [
        ...priorityItems,
        ...globalItems.filter((track) => !priorityIds.has(track.bvid)),
      ];
      recordPrioritySearchUsage(priorityCandidates, priorityOrigins, priorityMatches);
      state.search.globalError = globalError;
      state.search.hasSearched = true;
      state.search.loading = false;
      state.search.loadingMore = false;
      state.search.error =
        !priorityOnly && globalError && state.search.items.length === 0
          ? globalError
          : null;
      updateHeader();
      updateNav();
      if (state.view === 'search') renderViewContent(0);
      return;
    }

    state.search.loadingMore = true;
    state.search.error = null;
    if (state.view === 'search') renderViewContent(els.musicView.scrollTop);
    try {
      const page = state.search.page + 1;
      const result = await api.search({ keyword: query, page, order, duration });
      if (sequence !== searchSequence) return;
      const priorityIds = new Set(state.search.priorityItems.map((track) => track.bvid));
      const existing = new Set(state.search.items.map((track) => track.bvid));
      const appended = [];
      for (const track of core.uniqueTracks(result.items)) {
        if (priorityIds.has(track.bvid) || existing.has(track.bvid)) continue;
        existing.add(track.bvid);
        appended.push(track);
      }
      if (order === 'totalrank') {
        const previousGlobal = state.search.items.filter(
          (track) => !priorityIds.has(track.bvid)
        );
        state.search.items = [
          ...state.search.priorityItems,
          ...core.rankTracksByWeightedScore([...previousGlobal, ...appended], query),
        ];
      } else {
        state.search.items.push(...appended);
      }
      state.search.page = result.page || page;
      state.search.total = Math.max(
        state.search.total,
        Number(result.total) || state.search.items.length
      );
      state.search.totalPages = result.totalPages || 1;
      state.search.hasSearched = true;
      state.search.loadingMore = false;
      state.search.error = null;
      state.search.globalError = null;
      state.search.query = result.keyword || query;
      updateHeader();
      updateNav();
      if (state.view === 'search') renderViewContent(els.musicView.scrollTop);
    } catch (error) {
      if (sequence !== searchSequence) return;
      state.search.loadingMore = false;
      state.search.error = {
        message: error.message || '加载更多失败，请稍后重试。',
        code: error.code || 'SEARCH_ERROR',
      };
      if (state.view === 'search') renderViewContent(els.musicView.scrollTop);
    }
  }
  function loadMoreSearch() {
    if (state.search.loading || state.search.loadingMore) return;
    if (state.search.priorityOnly) return;
    runSearch({ reset: false, remember: false });
  }
  function onSearchSubmit(event) {
    event.preventDefault();
    const query = core.cleanString(els.searchInput.value, 80);
    if (!query) {
      showToast('输入歌曲名、歌手或视频关键词再搜索', { tone: 'info' });
      els.searchInput.focus();
      return;
    }
    els.searchInput.blur();
    runSearch({ reset: true, query, remember: true });
  }

  return {
    selectControl,
    searchSummaryText,
    searchFilterNote,
    buildSearchNotices,
    renderSearchView,
    updateDurationLabelsForCurrent,
    updateRowStates,
    updateSearchClear,
    focusSearch,
    triggerSearch,
    runSearch,
    loadMoreSearch,
    onSearchSubmit,
  };
}
