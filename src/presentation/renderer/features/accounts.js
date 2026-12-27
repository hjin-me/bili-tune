// Presentation feature extracted from app.js. Dependencies are supplied by the renderer composition scope.
import * as core from '../../../domain/index.js';
import * as priorityAccountsApp from '../../../application/priority-accounts.js';

export function createAccountsFeature(scope) {
  const {
    $,
    api,
    els,
    state,
    ui,
  } = scope;

  // Late-bound app services: the composition root fills these after all feature factories run.
  const h = (...args) => scope.h(...args);
  const icon = (...args) => scope.icon(...args);
  const openBrowserLogin = (...args) => scope.openBrowserLogin(...args);
  const persistLibraryNow = (...args) => scope.persistLibraryNow(...args);
  const renderViewContent = (...args) => scope.renderViewContent(...args);
  const runSearch = (...args) => scope.runSearch(...args);
  const showToast = (...args) => scope.showToast(...args);
  const updateNav = (...args) => scope.updateNav(...args);

  function priorityAccountByMid(mid) {
    return priorityAccountsApp.findPriorityAccount(state.library.priorityAccounts, mid);
  }
  function priorityEnabledCount() {
    return priorityAccountsApp.enabledPriorityAccountCount(state.library.priorityAccounts);
  }
  function enabledPriorityAccounts() {
    return priorityAccountsApp.enabledPriorityAccounts(state.library.priorityAccounts);
  }
  function priorityAccountProblemMessage(code) {
    if (code === 'duplicate-account') return '这个账号已经在优先账号列表里了。';
    if (code === 'configured-account-limit') {
      return `最多配置 ${core.PRIORITY_ACCOUNT_CONFIG_LIMIT} 个优先账号，请先移除一个。`;
    }
    if (code === 'invalid-account') return '没有读取到有效的账号信息。';
    if (code === 'enabled-account-limit') {
      return `最多同时启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个优先账号，请先停用其中一个。`;
    }
    return '操作未完成，请稍后重试。';
  }
  function priorityUsageFor(mid) {
    return core.priorityUsage(state.library.priorityStats, mid);
  }
  function trimPriorityAttribution() {
    const map = state.library.priorityAttribution;
    const keys = Object.keys(map);
    const overflow = keys.length - core.PRIORITY_ATTRIBUTION_LIMIT;
    for (let index = 0; index < overflow; index += 1) delete map[keys[index]];
  }
  function recordPrioritySearchUsage(candidates, origins, matches) {
    const configured = new Set(state.library.priorityAccounts.map((account) => account.mid));
    const credited = new Set();
    let changed = false;
    if (Array.isArray(candidates) && origins && typeof origins === 'object') {
      for (const track of candidates) {
        if (!track || !track.bvid) continue;
        if (!Object.prototype.hasOwnProperty.call(origins, track.bvid)) continue;
        const mid = String(origins[track.bvid] || '');
        if (!configured.has(mid)) continue;
        if (state.library.priorityAttribution[track.bvid] !== mid) {
          state.library.priorityAttribution[track.bvid] = mid;
          changed = true;
        }
        credited.add(mid);
      }
    }
    if (matches && typeof matches === 'object') {
      for (const [mid, count] of Object.entries(matches)) {
        if (configured.has(mid) && Number(count) > 0) credited.add(mid);
      }
    }
    if (credited.size) {
      for (const mid of credited) {
        const usage = priorityUsageFor(mid);
        state.library.priorityStats[mid] = {
          searches: usage.searches + 1,
          plays: usage.plays,
        };
      }
      changed = true;
    }
    if (changed) {
      trimPriorityAttribution();
      persistLibraryNow();
    }
  }
  function armPriorityPlay(bvid) {
    ui.pendingPriorityPlayBvid = typeof bvid === 'string' && bvid ? bvid : null;
  }
  function recordPriorityPlayIfReady(bvid) {
    if (!bvid || ui.pendingPriorityPlayBvid !== bvid) return;
    ui.pendingPriorityPlayBvid = null;
    const attribution = state.library.priorityAttribution;
    const origin = attribution && typeof attribution === 'object' ? attribution[bvid] : '';
    if (!origin) return;
    if (!state.library.priorityAccounts.some((account) => account.mid === origin)) return;
    const usage = priorityUsageFor(origin);
    state.library.priorityStats[origin] = {
      searches: usage.searches,
      plays: usage.plays + 1,
    };
    persistLibraryNow();
    const typing = document.activeElement && document.activeElement.id === 'priorityInput';
    if (state.view === 'accounts' && !typing) {
      renderViewContent(els.musicView.scrollTop);
    }
  }
  function markPrioritySettingsChanged() {
    ui.priorityVersion += 1;
    persistLibraryNow();
    updateNav();
  }
  function setPriorityFormMessage(errorNode, message) {
    ui.priorityAddError = message || '';
    if (errorNode) {
      errorNode.textContent = ui.priorityAddError;
      errorNode.hidden = !ui.priorityAddError;
    }
  }
  async function addPriorityAccountFromInput(rawValue, refs) {
    if (ui.priorityAddBusy) return;
    const mid = core.parseSpaceAccountId(String(rawValue || ''));
    if (!mid) {
      setPriorityFormMessage(
        refs.errorNode,
        '请输入 B 站空间链接或数字 UID，例如 486906719。'
      );
      if (refs.input) refs.input.focus();
      return;
    }
    const problem = priorityAccountsApp.priorityAccountAdditionProblem(
      state.library.priorityAccounts,
      mid
    );
    if (problem) {
      setPriorityFormMessage(refs.errorNode, priorityAccountProblemMessage(problem));
      return;
    }
    ui.priorityAddBusy = true;
    setPriorityFormMessage(refs.errorNode, '');
    if (refs.button) {
      refs.button.disabled = true;
      refs.button.replaceChildren(icon('loader', 16, 'spin'), '添加中…');
    }
    try {
      const account = await api.resolveAccount(mid);
      const result = priorityAccountsApp.addPriorityAccount(
        state.library.priorityAccounts,
        account
      );
      if (!result.ok) {
        setPriorityFormMessage(refs.errorNode, priorityAccountProblemMessage(result.code));
        return;
      }
      state.library.priorityAccounts = result.accounts;
      ui.priorityInputDraft = '';
      ui.priorityAddError = '';
      markPrioritySettingsChanged();
      showToast(
        result.enabled
          ? `已添加并启用优先账号：${result.account.name}`
          : `已添加优先账号：${result.account.name}（已停用，同时最多启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个）`,
        { tone: 'success' }
      );
      if (state.view === 'accounts') {
        // The form is about to be rebuilt; don't let the new button inherit the busy state.
        ui.priorityAddBusy = false;
        renderViewContent(els.musicView.scrollTop);
      }
    } catch (error) {
      setPriorityFormMessage(
        refs.errorNode,
        error.message || '账号添加失败，请稍后重试。'
      );
    } finally {
      ui.priorityAddBusy = false;
      if (refs.button && refs.button.isConnected) {
        refs.button.disabled = false;
        refs.button.replaceChildren(icon('plus', 16), '添加账号');
      }
      if (refs.input && refs.input.isConnected) refs.input.focus();
    }
  }
  function movePriorityAccount(index, direction) {
    const account = state.library.priorityAccounts[index];
    if (!account) return;
    const result = priorityAccountsApp.movePriorityAccount(
      state.library.priorityAccounts,
      account.mid,
      direction
    );
    if (!result.ok || !result.changed) return;
    state.library.priorityAccounts = result.accounts;
    markPrioritySettingsChanged();
    renderViewContent(els.musicView.scrollTop);
  }
  function togglePriorityAccount(mid) {
    const result = priorityAccountsApp.togglePriorityAccount(
      state.library.priorityAccounts,
      mid
    );
    if (!result.ok) {
      if (result.code === 'enabled-account-limit') {
        showToast(priorityAccountProblemMessage(result.code), { tone: 'info' });
      }
      return;
    }
    if (!result.changed) return;
    state.library.priorityAccounts = result.accounts;
    markPrioritySettingsChanged();
    renderViewContent(els.musicView.scrollTop);
    showToast(`${result.account.enabled ? '已启用' : '已停用'}优先账号：${result.account.name}`, {
      tone: 'info',
    });
  }
  function removePriorityAccount(mid) {
    const result = priorityAccountsApp.removePriorityAccount(
      state.library.priorityAccounts,
      mid
    );
    if (!result.ok) return;
    state.library.priorityAccounts = result.accounts;
    ui.priorityAddError = '';
    markPrioritySettingsChanged();
    renderViewContent(els.musicView.scrollTop);
    showToast(`已移除优先账号：${result.removed.name}`, { tone: 'info' });
  }
  function setPrioritySearchMode(mode, options = {}) {
    if (!core.PRIORITY_SEARCH_MODES.includes(mode)) return;
    if (state.library.prioritySearchMode === mode) {
      if (options.rerun) runSearch({ reset: true, remember: false });
      return;
    }
    state.library.prioritySearchMode = mode;
    markPrioritySettingsChanged();
    if (state.view === 'accounts') renderViewContent(els.musicView.scrollTop);
    if (options.rerun) runSearch({ reset: true, remember: false });
    if (options.silent !== true) {
      showToast(`搜索方式：${mode === 'only' ? '只看优先账号' : '优先展示'}`, {
        tone: 'info',
      });
    }
  }
  function useGlobalSearchMode() {
    setPrioritySearchMode('prefer', { rerun: true, silent: true });
  }
  function buildPriorityAccountRow(account, index, total, enabledLimitReached) {
    const avatar = h('span', { class: 'priority-avatar', 'aria-hidden': 'true' });
    if (account.face) {
      avatar.appendChild(
        h('img', {
          src: account.face,
          alt: '',
          draggable: 'false',
          onError: () => avatar.replaceChildren(icon('user', 18)),
        })
      );
    } else {
      avatar.appendChild(icon('user', 18));
    }
    const meta = [`UID ${account.mid}`];
    if (core.isBuiltInPriorityAccount(account.mid)) meta.push('内置');
    if (account.fans) meta.push(`${core.formatCount(account.fans)} 粉丝`);
    if (account.archiveCount) meta.push(`${core.formatCount(account.archiveCount)} 投稿`);
    const usage = priorityUsageFor(account.mid);
    const showUsage = usage.searches > 0 || usage.plays > 0;
    const underused = core.isPriorityAccountUnderused(account, state.library.priorityStats);
    const enableBlocked = !account.enabled && enabledLimitReached;
    return h(
      'div',
      {
        class: `priority-account-row${account.enabled ? '' : ' is-disabled'}`,
        dataset: { mid: account.mid, enabled: account.enabled ? 'true' : 'false' },
      },
      h('span', { class: 'priority-rank', text: String(index + 1).padStart(2, '0') }),
      avatar,
      h(
        'div',
        { class: 'priority-account-copy' },
        h('strong', { text: account.name }),
        h('span', { text: meta.join(' · ') }),
        showUsage
          ? h(
              'div',
              { class: 'priority-usage-line' },
              h('span', {
                class: 'priority-usage-count',
                text: `检索命中 ${usage.searches} 次 · 播放 ${usage.plays} 次`,
              }),
              underused
                ? h(
                    'span',
                    { class: 'priority-unused-hint' },
                    icon('alert-circle', 12),
                    `检索命中 ${usage.searches} 次仍未播放，建议关闭`
                  )
                : null,
              underused
                ? h(
                    'button',
                    {
                      class: 'priority-unused-close',
                      type: 'button',
                      title: `关闭频繁未使用的优先账号 ${account.name}`,
                      'aria-label': `关闭频繁未使用的优先账号 ${account.name}`,
                      onClick: () => togglePriorityAccount(account.mid),
                    },
                    '关闭'
                  )
                : null
            )
          : null
      ),
      h(
        'div',
        { class: 'priority-account-controls' },
        h(
          'button',
          {
            class: 'priority-move-btn',
            type: 'button',
            title: '上移（更优先）',
            'aria-label': `上移 ${account.name}`,
            disabled: index === 0,
            onClick: () => movePriorityAccount(index, -1),
          },
          icon('chevron-up', 16)
        ),
        h(
          'button',
          {
            class: 'priority-move-btn',
            type: 'button',
            title: '下移',
            'aria-label': `下移 ${account.name}`,
            disabled: index === total - 1,
            onClick: () => movePriorityAccount(index, 1),
          },
          icon('chevron-down', 16)
        ),
        h(
          'button',
          {
            class: `priority-switch${account.enabled ? ' is-on' : ''}`,
            type: 'button',
            role: 'switch',
            'aria-checked': account.enabled ? 'true' : 'false',
            'aria-label': `${account.enabled ? '停用' : '启用'}优先账号 ${account.name}`,
            title: account.enabled
              ? '已启用，点击停用'
              : enableBlocked
                ? `最多同时启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个，请先停用其他账号`
                : '已停用，点击启用',
            onClick: () => togglePriorityAccount(account.mid),
          },
          h('span', { class: 'priority-switch-knob' })
        ),
        h(
          'button',
          {
            class: 'icon-btn priority-remove-btn',
            type: 'button',
            title: '移除账号',
            'aria-label': `移除 ${account.name}`,
            onClick: () => removePriorityAccount(account.mid),
          },
          icon('trash', 16)
        )
      )
    );
  }
  function renderAccountsView() {
    const accounts = state.library.priorityAccounts;
    const enabledCount = accounts.filter((account) => account.enabled).length;
    const enabledLimitReached = enabledCount >= core.PRIORITY_ACCOUNT_LIMIT;
    const mode = state.library.prioritySearchMode === 'only' ? 'only' : 'prefer';
    const root = h('div', { class: 'accounts-view' });

    root.appendChild(
      h(
        'div',
        { class: 'page-head' },
        h(
          'div',
          { class: 'page-head-copy' },
          h('p', { class: 'kicker', text: '搜索设置' }),
          h('h2', { text: '让熟悉的声音，先出现。' }),
          h('p', {
            text: '搜索歌曲时，先在你指定的 B 站账号里查找；优先结果按综合权重排序并最多展示 5 条，再用全站结果补齐。',
          })
        ),
        h(
          'div',
          { class: 'page-actions' },
          state.account.loggedIn
            ? h(
                'span',
                { class: 'priority-status-pill is-ready', id: 'priorityLoginStatus' },
                icon('check', 13),
                'B 站已登录'
              )
            : h(
                'span',
                { class: 'priority-status-pill', id: 'priorityLoginStatus' },
                icon('lock', 13),
                '未登录 B 站'
              )
        )
      )
    );

    if (!state.account.loggedIn) {
      root.appendChild(
        h(
          'div',
          { class: 'priority-login-banner', id: 'priorityLoginBanner' },
          icon('lock', 18),
          h(
            'div',
            { class: 'priority-login-copy' },
            h('strong', { text: '账号内搜索需要登录 B 站' }),
            h('span', {
              text: '登录后，搜索会先查询下面启用的账号。未登录时，搜索仍会正常使用全站结果。',
            })
          ),
          h(
            'button',
            {
              class: 'btn btn-soft btn-sm',
              type: 'button',
              id: 'priorityLoginBtn',
              onClick: () => openBrowserLogin(),
            },
            icon('login', 15),
            '去登录 B 站'
          )
        )
      );
    }

    const errorNode = h('p', {
      class: 'priority-form-error',
      id: 'priorityAddError',
      role: 'alert',
      hidden: !ui.priorityAddError,
      text: ui.priorityAddError || '',
    });
    const addButton = h(
      'button',
      {
        class: 'btn btn-primary priority-add-btn',
        id: 'priorityAddBtn',
        type: 'submit',
        disabled: ui.priorityAddBusy,
      },
      icon(ui.priorityAddBusy ? 'loader' : 'plus', 16, ui.priorityAddBusy ? 'spin' : ''),
      ui.priorityAddBusy ? '添加中…' : '添加账号'
    );
    const input = h('input', {
      class: 'priority-input',
      id: 'priorityInput',
      type: 'text',
      placeholder: '粘贴 B 站空间链接，或输入 UID（例如 486906719）',
      maxlength: '300',
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-label': 'B 站空间链接或 UID',
    });
    input.value = ui.priorityInputDraft || '';
    input.addEventListener('input', () => {
      ui.priorityInputDraft = input.value;
      if (ui.priorityAddError) setPriorityFormMessage(errorNode, '');
    });
    const addForm = h(
      'form',
      {
        class: 'priority-add-form',
        id: 'priorityAddForm',
        onSubmit: (event) => {
          event.preventDefault();
          addPriorityAccountFromInput(input.value, {
            input,
            button: addButton,
            errorNode,
          });
        },
      },
      h(
        'div',
        { class: 'priority-add-row' },
        h('span', { class: 'priority-input-icon' }, icon('link', 18)),
        input,
        addButton
      ),
      h(
        'div',
        { class: 'priority-add-hint' },
        icon('sparkles', 13),
        h('span', {
          text: '快捷方式：在 B 站打开任意 UP 主主页，复制地址栏链接粘贴到这里；纯数字 UID 也可以，按回车即可添加。',
        })
      ),
      errorNode
    );
    const addPanel = h(
      'section',
      { class: 'panel priority-add-panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '快捷添加' }),
          h('p', {
            text: `最多配置 ${core.PRIORITY_ACCOUNT_CONFIG_LIMIT} 个优先账号，同时最多启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个，按你的顺序查询`,
          })
        ),
        h('span', {
          class: 'priority-limit-pill',
          text: `已启用 ${enabledCount} / ${core.PRIORITY_ACCOUNT_LIMIT}`,
        })
      ),
      addForm
    );

    const modeOptions = [
      {
        value: 'prefer',
        iconName: 'star',
        title: '优先展示',
        description: '指定账号的匹配视频以相似度为主取前 5 条置顶，全站结果继续补齐。',
      },
      {
        value: 'only',
        iconName: 'search',
        title: '只看优先账号',
        description: '只展示指定账号里的匹配视频；找不到时不会回退全站。',
      },
    ];
    const modePanel = h(
      'section',
      { class: 'panel priority-mode-panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '搜索方式' }),
          h('p', { text: '优先账号的结果怎样出现' })
        )
      ),
      h(
        'div',
        {
          class: 'priority-mode-options',
          role: 'radiogroup',
          'aria-label': '优先账号搜索方式',
        },
        modeOptions.map((option) => {
          const active = mode === option.value;
          return h(
            'button',
            {
              class: `priority-mode-option${active ? ' is-on' : ''}`,
              type: 'button',
              role: 'radio',
              'aria-checked': active ? 'true' : 'false',
              dataset: { priorityMode: option.value },
              onClick: () => setPrioritySearchMode(option.value),
            },
            h('span', { class: 'priority-mode-icon' }, icon(option.iconName, 18)),
            h(
              'span',
              { class: 'priority-mode-copy' },
              h('strong', { text: option.title }),
              h('span', { text: option.description })
            ),
            h(
              'span',
              { class: 'priority-mode-check' },
              active ? icon('check', 14) : null
            )
          );
        })
      ),
      h('p', {
        class: 'priority-mode-note',
        text: '综合排序：全站按相似度 40% / 播放 30% / 收藏 30%；优先账号按相似度 90% / 播放 10%。低于 50 秒的视频会大幅降权。',
      }),
      h('p', {
        class: 'priority-mode-note',
        text: '没有启用中的优先账号时，搜索仍按全站进行。',
      })
    );

    root.appendChild(h('div', { class: 'priority-top-grid' }, addPanel, modePanel));

    const listPanel = h(
      'section',
      { class: 'panel priority-list-panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
            h('h3', { text: '优先账号列表' }),
            h('p', {
              text: accounts.length
                ? `已配置 ${accounts.length} 个 · 已启用 ${enabledCount} / ${core.PRIORITY_ACCOUNT_LIMIT} 个${enabledLimitReached ? '（已达上限）' : ''} · 优先结果按综合权重取前 5 条`
                : '还没有配置优先账号',
            })
        ),
        accounts.length
          ? h(
              'span',
              { class: 'priority-order-hint' },
              icon('chevron-up', 13),
              '用上下箭头调整优先顺序'
            )
          : null
      ),
      accounts.length
        ? h(
            'div',
            { class: 'priority-account-list', id: 'priorityAccountList' },
            accounts.map((account, index) =>
              buildPriorityAccountRow(account, index, accounts.length, enabledLimitReached)
            )
          )
        : h(
            'div',
            { class: 'priority-empty', id: 'priorityEmpty' },
            h('span', { class: 'priority-empty-icon' }, icon('star', 24)),
            h(
              'div',
              {},
              h('strong', { text: '把常听的官方账号放在这里' }),
              h('p', {
                text: '添加后，搜索会先在这些账号的投稿里查找，再把全站结果接在后面。',
              })
            )
          )
    );
    root.appendChild(listPanel);
    root.appendChild(
      h(
        'p',
        { class: 'priority-footnote' },
        icon('lock', 13),
        h('span', {
          text: `账号内搜索需要登录 B 站；同时最多启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个账号，优先结果最多展示 ${core.PRIORITY_DISPLAY_LIMIT} 条，并缓存 5 分钟。使用统计仅保存在本机。`,
        })
      )
    );
    return root;
  }

  return {
    priorityAccountByMid,
    priorityEnabledCount,
    enabledPriorityAccounts,
    priorityAccountProblemMessage,
    priorityUsageFor,
    trimPriorityAttribution,
    recordPrioritySearchUsage,
    armPriorityPlay,
    recordPriorityPlayIfReady,
    markPrioritySettingsChanged,
    setPriorityFormMessage,
    addPriorityAccountFromInput,
    movePriorityAccount,
    togglePriorityAccount,
    removePriorityAccount,
    setPrioritySearchMode,
    useGlobalSearchMode,
    buildPriorityAccountRow,
    renderAccountsView,
  };
}
