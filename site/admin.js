/** Protected CMS client: no credentials or session tokens are written to browser storage. */
(() => {
  const $ = (s) => document.querySelector(s);
  const securityTabList = $('.account-security-tabs');
  const securityTabs = [...securityTabList.querySelectorAll('[role="tab"]')];
  function selectSecurityTab(selectedTab) {
    for (const tab of securityTabs) {
      const selected = tab === selectedTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    }
    // On phones the row of tabs scrolls sideways; keep the open one in sight.
    securityTabList.scrollLeft =
      selectedTab.offsetLeft - (securityTabList.clientWidth - selectedTab.offsetWidth) / 2;
  }
  securityTabList.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) selectSecurityTab(tab);
  });
  securityTabList.addEventListener('keydown', (event) => {
    const visibleTabs = securityTabs.filter((t) => !t.hidden);
    const index = visibleTabs.indexOf(event.target);
    const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (index === -1 || (!offset && event.key !== 'Home' && event.key !== 'End')) return;
    event.preventDefault();
    const last = visibleTabs.length - 1;
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : (index + offset + last + 1) % (last + 1);
    selectSecurityTab(visibleTabs[next]);
    visibleTabs[next].focus();
  });
  // Settings links open one tab: /admin#security-email, -verification, -accounts, -password, -authenticator.
  const securityHash = () => /^#security(?:-([a-z]+))?$/.exec(location.hash);
  function openLinkedTab() {
    const tab = securityTabs.find((t) => t.id === 'security-tab-' + (securityHash()?.[1] || 'password'));
    if (tab && !tab.hidden) selectSecurityTab(tab);
  }
  window.addEventListener('hashchange', () => {
    if (framed && securityHash()) openLinkedTab();
  });
  // Signed in, this page uses the back office's own menu and view; the sign-in page keeps its header.
  const mainArea = $('main');
  const signInHeader = document.createElement('div');
  signInHeader.hidden = true;
  let framed = false;
  function showFrame(session) {
    if (framed) return;
    framed = true;
    // The menu's links are relative to /admin, without a slash at the end.
    if (location.pathname.endsWith('/'))
      history.replaceState(null, '', location.pathname.slice(0, -1) + location.hash);
    window.TechouseAdmin = session;
    signInHeader.append(...$('#header').childNodes);
    document.body.append(signInHeader);
    mainArea.id = 'main';
    mainArea.classList.remove('account-container', 'account-main');
    const section = $('#account-security');
    section.classList.add('office-frame');
    section.insertAdjacentHTML(
      'afterbegin',
      window.TechouseOfficeShell.top('Account security', 'Your sign-in and inquiry emails.', '', {
        back: ['Settings', '/office/settings'],
      }),
    );
    section.querySelector('.office-bar').after($('#notice'));
    window.TechouseOfficeShell.mount('security', 'hills');
  }
  function hideFrame() {
    $('#account-security').hidden = true;
    if (!framed) return;
    framed = false;
    window.TechouseOfficeShell.unmount();
    delete window.TechouseAdmin;
    $('#header').replaceChildren(...signInHeader.childNodes);
    signInHeader.remove();
    mainArea.prepend($('#notice'));
    mainArea.removeAttribute('id');
    mainArea.classList.add('account-container', 'account-main');
    $('#account-security').classList.remove('office-frame');
    $('#account-security').querySelectorAll('.office-view, .office-bar').forEach((el) => el.remove());
  }
  let csrf = '';
  let currentRole = 'staff';
  const notice = (s) => ($('#notice').textContent = s);
  async function api(path, options = {}) {
    const response = await fetch('/api/' + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        ...options.headers,
      },
    });
    const value = await response.json();
    if (!response.ok) {
      if (response.status === 401 && path.startsWith('admin/')) {
        hideFrame();
        $('#logout').hidden = true;
        $('#auth').hidden = false;
        $('#login').hidden = false;
        $('#mfa').hidden = true;
      }
      throw Object.assign(Error(value.error || 'Request failed'), { status: response.status });
    }
    return value;
  }
  function busy(form, value) {
    form.querySelectorAll('button').forEach((b) => (b.disabled = value));
  }
  const setupToken = new URLSearchParams(location.hash.slice(1)).get('setup');
  if (setupToken) {
    history.replaceState(null, '', location.pathname);
    $('#setup').hidden = false;
    $('#login').hidden = true;
  }
  $('#setup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.target));
    if (fields.password !== fields.confirmation) {
      notice('Passwords do not match.');
      return;
    }
    busy(e.target, true);
    try {
      const result = await api('auth/setup', {
        method: 'POST',
        body: JSON.stringify({ token: setupToken, password: fields.password }),
      });
      $('#setup').reset();
      $('#setup').hidden = true;
      $('#login').hidden = false;
      $('#login [name=email]').value = result.email;
      notice('Password set. Sign in to enroll your authenticator.');
    } catch (error) {
      notice(error.message);
    } finally {
      busy(e.target, false);
    }
  });
  const resetToken = new URLSearchParams(location.hash.slice(1)).get('reset');
  if (resetToken && !setupToken) {
    history.replaceState(null, '', location.pathname);
    $('#login').hidden = true;
    $('#reset-password').hidden = false;
  }
  $('#show-forgot').onclick = () => {
    $('#forgot-password [name=email]').value = $('#login [name=email]').value;
    $('#login').hidden = true;
    $('#forgot-password').hidden = false;
    $('#forgot-password [name=email]').focus();
    notice('');
  };
  $('#cancel-forgot').onclick = () => {
    $('#forgot-password').hidden = true;
    $('#login').hidden = false;
    $('#login [name=email]').focus();
    notice('');
  };
  $('#forgot-password').onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    busy(form, true);
    try {
      await api('auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: form.elements.email.value }),
      });
      notice('If this account can reset its password, we’ll email a reset link.');
    } catch (error) {
      notice(error.message);
    } finally {
      busy(form, false);
    }
  };
  $('#reset-password').onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { password, confirmation } = Object.fromEntries(new FormData(form));
    if (password !== confirmation) return notice('Passwords do not match.');
    busy(form, true);
    try {
      await api('auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, password }),
      });
      form.reset();
      form.hidden = true;
      $('#login').hidden = false;
      notice('Password reset. Sign in with your new password and authenticator.');
    } catch (error) {
      notice(error.message);
    } finally {
      busy(form, false);
    }
  };
  const inquiryVerificationForm = $('#inquiry-verification-settings');
  const inquiryVerificationFields = inquiryVerificationForm.querySelector('fieldset');
  const inquiryVerificationResult = $('#inquiry-verification-result');
  const { required: verificationCheckbox, password: verificationPassword } =
    inquiryVerificationForm.elements;
  let savedVerification;

  function showVerification(message = '') {
    verificationCheckbox.checked = savedVerification.required;
    inquiryVerificationResult.textContent = [
      message,
      savedVerification.required ? 'Email codes are required.' : 'Email codes are off.',
      savedVerification.blockedReason,
    ]
      .filter(Boolean)
      .join(' ');
  }

  async function loadInquiryVerification(message = '') {
    try {
      savedVerification = await api('admin/inquiry-verification');
      showVerification(message);
    } catch (error) {
      if (savedVerification) verificationCheckbox.checked = savedVerification.required;
      savedVerification = undefined;
      inquiryVerificationResult.textContent = [
        message,
        'Could not confirm the saved setting.',
        error.message,
      ]
        .filter(Boolean)
        .join(' ');
    } finally {
      inquiryVerificationFields.disabled = !savedVerification?.available;
    }
  }
  verificationCheckbox.addEventListener('change', () => {
    if (!savedVerification) return;
    if (verificationCheckbox.checked === savedVerification.required) {
      showVerification();
    } else {
      inquiryVerificationResult.textContent = [
        'Unsaved change. Enter your current password and save.',
        verificationCheckbox.checked && savedVerification.blockedReason,
      ]
        .filter(Boolean)
        .join(' ');
    }
  });
  inquiryVerificationForm.onsubmit = async (event) => {
    event.preventDefault();
    if (inquiryVerificationFields.disabled || !savedVerification?.available) return;
    const payload = {
      required: verificationCheckbox.checked,
      password: verificationPassword.value,
    };
    inquiryVerificationFields.disabled = true;
    inquiryVerificationResult.textContent = 'Saving verification setting…';
    try {
      const settings = await api('admin/inquiry-verification', {
        method: 'PUT',
        keepalive: true,
        body: JSON.stringify(payload),
      });
      savedVerification = {
        ...savedVerification,
        required: settings.required,
        blockedReason: settings.required ? '' : savedVerification.blockedReason,
      };
      showVerification('Saved.');
      inquiryVerificationFields.disabled = false;
    } catch (error) {
      await loadInquiryVerification('Save could not be confirmed. ' + error.message);
    } finally {
      verificationPassword.value = '';
    }
  };
  const mailForm = $('#mail-settings');
  const mailTestForm = $('#mail-test-settings');
  const mailTest = $('#mail-test');
  const mailResult = $('#mail-result');
  const testMessages = {
    accepted: 'Last test accepted by the provider.',
    limited: 'Last test blocked by a provider rate limit or quota.',
    rejected: 'Last test rejected. Check sender, API key and recipient.',
    failed: 'Last test failed. Check the provider logs.',
  };
  let mailConfig;
  let mailWorking = false;

  function showProviderStatus() {
    const { provider, sender, apiKey, useWorkerSettings } = mailForm.elements;
    const connection = mailConfig?.connections[provider.value];
    sender.placeholder = connection?.sender || 'no-reply@example.com';
    apiKey.placeholder = connection?.keySource === 'backoffice'
      ? 'Encrypted key saved'
      : connection?.keySource === 'worker' ? 'Using Worker key' : 'Enter a provider API key';
    mailForm.querySelector('fieldset').disabled = !connection?.canConfigure;
    const test = connection?.lastTest;
    $('#mail-provider-status').textContent = [
      connection?.ready ? 'Sender and API key configured.' : 'A sender and API key are required.',
      test
        ? [testMessages[test.status], test.recipient, new Date(test.at).toLocaleString()].join(' · ')
        : 'Delivery has not been tested for this configuration.',
      provider.value === 'resend' && /@resend\.dev(?:>|\s|$)/i.test(connection?.sender || '')
        && 'Resend’s test sender is restricted to the account signup inbox.',
      connection && !connection.canConfigure && 'Apply the mail connection migration to edit credentials here.',
    ].filter(Boolean).join(' ');
    mailTest.disabled =
      mailWorking || !connection?.ready || provider.value !== mailConfig?.provider ||
      Boolean(sender.value || apiKey.value || useWorkerSettings.checked);
  }

  async function loadMail() {
    mailConfig = await api('admin/mail');
    mailForm.elements.recipient.value = mailConfig.recipient;
    mailForm.elements.provider.value = mailConfig.provider;
    mailTestForm.elements.testRecipient.placeholder = mailConfig.recipient;
    showProviderStatus();
  }
  mailForm.elements.provider.onchange = () => {
    mailForm.elements.sender.value = '';
    mailForm.elements.apiKey.value = '';
    mailForm.elements.useWorkerSettings.checked = false;
    showProviderStatus();
  };
  mailForm.addEventListener('input', showProviderStatus);
  function mailBusy(active) {
    mailWorking = active;
    busy(mailForm, active);
    showProviderStatus();
  }
  mailForm.onsubmit = async (event) => {
    event.preventDefault();
    if (mailWorking) return;
    const form = new FormData(mailForm);
    const payload = Object.fromEntries(form);
    payload.useWorkerSettings = form.has('useWorkerSettings');
    mailBusy(true);
    try {
      await api('admin/mail', { method: 'PUT', body: JSON.stringify(payload) });
      mailForm.elements.sender.value = '';
      mailForm.elements.useWorkerSettings.checked = false;
      await loadMail();
      void loadInquiryVerification();
      mailResult.textContent = 'Email settings saved.';
    } catch (error) {
      mailResult.textContent = error.message;
    } finally {
      mailForm.elements.password.value = '';
      mailForm.elements.apiKey.value = '';
      mailBusy(false);
    }
  };
  mailTestForm.onsubmit = async (event) => {
    event.preventDefault();
    if (mailTest.disabled) return;
    const recipient = mailTestForm.elements.testRecipient.value.trim();
    mailBusy(true);
    mailResult.textContent = 'Sending test email…';
    try {
      const { test } = await api('admin/mail/test', {
        method: 'POST',
        body: JSON.stringify(recipient ? { recipient } : {}),
      });
      mailConfig.connections[mailConfig.provider].lastTest = test;
      mailResult.textContent = 'The provider accepted the test. Check ' + test.recipient + '.';
    } catch (error) {
      mailResult.textContent = error.message;
      await loadMail().catch(() => {});
    } finally {
      mailBusy(false);
    }
  };
  function authStage(stage, email = '') {
    const mfa = stage !== 'login';
    $('#auth').dataset.step = stage;
    $('#auth-heading').textContent = mfa
      ? stage === 'enroll'
        ? 'Set up your protection.'
        : 'One more step.'
      : 'Welcome back.';
    $('#auth-description').textContent = mfa
      ? stage === 'enroll'
        ? 'Connect your authenticator to keep your workspace secure.'
        : 'Confirm it’s you before opening your workspace.'
      : 'Sign in to manage your website content, projects and inquiries.';
    document.querySelectorAll('[data-auth-step]').forEach((item) => {
      if (item.dataset.authStep === (mfa ? 'mfa' : 'login'))
        item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    $('#auth-email').textContent = email;
    $('#login-password').type = 'password';
    document.querySelector('.auth-password-toggle').textContent = 'Show';
    document.querySelector('.auth-password-toggle').setAttribute('aria-pressed', 'false');
    $('#use-recovery').hidden = stage === 'enroll';
    recoveryMode(false);
  }
  function recoveryMode(enabled) {
    const input = $('#auth-code');
    input.value = '';
    input.maxLength = enabled ? 64 : 6;
    input.inputMode = enabled ? 'text' : 'numeric';
    input.placeholder = enabled ? 'Paste your recovery code' : '000000';
    if (enabled) input.removeAttribute('pattern');
    else input.pattern = '[0-9]{6}';
    input.classList.toggle('is-recovery-code', enabled);
    $('#auth-code-label').textContent = enabled ? 'Recovery code' : 'Authenticator code';
    $('#auth-code-help').textContent = enabled
      ? 'Use one of the unused recovery codes you saved during setup.'
      : 'Enter the 6-digit code from your authenticator app.';
    $('#use-recovery').textContent = enabled
      ? 'Use my authenticator instead'
      : 'Use a recovery code instead';
    $('#use-recovery').setAttribute('aria-pressed', String(enabled));
  }
  $('#use-recovery').onclick = () => {
    recoveryMode($('#use-recovery').getAttribute('aria-pressed') !== 'true');
    $('#auth-code').focus();
  };
  document.querySelector('.auth-password-toggle').onclick = (event) => {
    const input = $('#login-password'),
      visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    event.currentTarget.textContent = visible ? 'Hide' : 'Show';
    event.currentTarget.setAttribute('aria-pressed', String(visible));
  };
  function showAuthenticatorChallenge(result, email) {
    csrf = result.csrf;
    authStage(result.stage, email);
    $('#login').reset();
    $('#login').hidden = true;
    $('#mfa').hidden = false;
    $('#enrollment').hidden = result.stage !== 'enroll';
    $('#secret').textContent = result.secret || '';
    const canvas = $('#mfa-qr');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (result.secret) {
      const qr = qrcodegen.QrCode.encodeText(result.uri, qrcodegen.QrCode.Ecc.MEDIUM);
      const scale = 5,
        border = 4;
      canvas.width = canvas.height = (qr.size + border * 2) * scale;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#000';
      for (let y = 0; y < qr.size; y++)
        for (let x = 0; x < qr.size; x++)
          if (qr.getModule(x, y))
            ctx.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
    }

    $('#mfa-title').textContent =
      result.stage === 'enroll' ? 'Scan. Connect. Confirm.' : 'Verify your sign-in';
    $('#mfa input').focus();
  }
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    busy(e.target, true);
    notice('');
    try {
      const result = await api('auth/login', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
      });
      showAuthenticatorChallenge(result, $('#login [name=email]').value.trim());
    } catch (error) {
      notice(error.message);
    } finally {
      busy(e.target, false);
    }
  });
  $('#restart').onclick = () => {
    csrf = '';
    notice('');
    authStage('login');
    $('#mfa').hidden = true;
    $('#secret').textContent = '';
    $('#mfa-qr').getContext('2d').clearRect(0, 0, $('#mfa-qr').width, $('#mfa-qr').height);
    $('#login').hidden = false;
    $('#mfa').reset();
  };
  $('#mfa').addEventListener('submit', async (e) => {
    e.preventDefault();
    busy(e.target, true);
    notice('');
    try {
      const result = await api('auth/verify', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
      });
      csrf = result.csrf;
      $('#mfa').reset();
      $('#secret').textContent = '';
      $('#mfa-qr').getContext('2d').clearRect(0, 0, $('#mfa-qr').width, $('#mfa-qr').height);
      $('#auth').hidden = true;
      $('#logout').hidden = false;
      if (result.recoveryCodes) {
        $('#recovery').hidden = false;
        $('#recovery-codes').textContent = result.recoveryCodes.join('\n');
      } else await load();
    } catch (error) {
      notice(error.message);
    } finally {
      busy(e.target, false);
    }
  });
  $('#saved-codes').onclick = async () => {
    $('#recovery-codes').textContent = '';
    $('#recovery').hidden = true;
    await load().catch((e) => notice(e.message));
  };
  async function signOut() {
    try {
      await api('auth/logout', { method: 'POST', body: '{}' });
      location.reload();
    } catch (e) {
      // The session has already ended, so show the sign-in page.
      if (e.status === 401) location.reload();
      else notice(e.message);
    }
  }
  $('#logout').onclick = signOut;
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-secure-signout]')) signOut();
  });
  const accountsTab = $('#security-tab-accounts');
  const registerForm = $('#register-account-form');
  const inviteLinkBox = $('#invite-link-box');
  const inviteLinkUrl = $('#invite-link-url');
  const accountsResult = $('#accounts-result');
  const teamAccountsList = $('#team-accounts-list');
  const pendingInvitesSection = $('#pending-invites-section');
  const pendingInvitesList = $('#pending-invites-list');

  const escapeHtml = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function renderTeamAccounts(data) {
    teamAccountsList.innerHTML = '';
    for (const acc of data.accounts || []) {
      const row = document.createElement('div');
      row.className = 'team-account-row';
      const roleLabel = acc.role === 'system_admin' ? 'System admin' : 'Office staff';
      row.innerHTML = `<div class="team-account-meta"><div class="team-account-identity"><strong>${escapeHtml(acc.name)}</strong><span class="team-account-email">${escapeHtml(acc.email)}${acc.isSelf ? ' (you)' : ''}</span></div><span class="team-role-badge">${roleLabel} · ${acc.mfaEnrolled ? 'MFA active' : 'MFA pending'}</span></div><div class="team-account-actions"><form class="team-rename-form"><input type="text" name="name" maxlength="40" required value="${escapeHtml(acc.name)}" aria-label="Display name for ${escapeHtml(acc.email)}" /><button class="button outline small" type="submit">Save name</button></form>${acc.isSelf ? '' : '<button class="button outline small account-sensitive-action" type="button" data-open-remove>Remove account</button>'}</div>`;

      const renameForm = row.querySelector('.team-rename-form');
      renameForm.onsubmit = async (event) => {
        event.preventDefault();
        busy(renameForm, true);
        accountsResult.textContent = '';
        try {
          await api('admin/accounts/profile', {
            method: 'PATCH',
            body: JSON.stringify({ email: acc.email, name: renameForm.elements.name.value }),
          });
          accountsResult.textContent = `Display name updated for ${acc.email}.`;
          await loadTeamAccounts();
        } catch (error) {
          accountsResult.textContent = error.message;
        } finally {
          busy(renameForm, false);
        }
      };

      const removeBtn = row.querySelector('[data-open-remove]');
      if (removeBtn) {
        removeBtn.onclick = () => {
          if (row.querySelector('.team-remove-confirm')) return;
          const confirmForm = document.createElement('form');
          confirmForm.className = 'team-remove-confirm';
          confirmForm.innerHTML = `<input type="password" name="password" autocomplete="current-password" placeholder="Your current password" aria-label="Your current password" required /><button class="button small account-sensitive-action" type="submit">Confirm remove</button><button class="button outline small" type="button" data-cancel-remove>Cancel</button>`;
          confirmForm.querySelector('[data-cancel-remove]').onclick = () => confirmForm.remove();
          confirmForm.onsubmit = async (event) => {
            event.preventDefault();
            busy(confirmForm, true);
            accountsResult.textContent = '';
            try {
              await api('admin/accounts', {
                method: 'DELETE',
                body: JSON.stringify({
                  email: acc.email,
                  password: confirmForm.elements.password.value,
                }),
              });
              accountsResult.textContent = `Removed account ${acc.email}.`;
              await loadTeamAccounts();
            } catch (error) {
              accountsResult.textContent = error.message;
              busy(confirmForm, false);
            }
          };
          row.appendChild(confirmForm);
          confirmForm.elements.password.focus();
        };
      }
      teamAccountsList.appendChild(row);
    }

    const invites = data.invitations || [];
    pendingInvitesSection.hidden = !invites.length;
    pendingInvitesList.innerHTML = '';
    for (const inv of invites) {
      const row = document.createElement('div');
      row.className = 'team-account-row';
      const roleLabel = inv.role === 'system_admin' ? 'System admin' : 'Office staff';
      const expiresText = new Date(inv.expires).toLocaleString();
      row.innerHTML = `<div class="team-account-meta"><div class="team-account-identity"><strong>${escapeHtml(inv.name)}</strong><span class="team-account-email">${escapeHtml(inv.email)}</span></div><span class="team-role-badge">${roleLabel} · Expires ${escapeHtml(expiresText)}</span></div><div class="team-account-actions"><button class="button outline small account-sensitive-action" type="button">Revoke link</button></div>`;
      row.querySelector('button').onclick = async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        try {
          await api('admin/accounts/invite', {
            method: 'DELETE',
            body: JSON.stringify({ email: inv.email }),
          });
          accountsResult.textContent = `Revoked setup link for ${inv.email}.`;
          await loadTeamAccounts();
        } catch (error) {
          accountsResult.textContent = error.message;
          btn.disabled = false;
        }
      };
      pendingInvitesList.appendChild(row);
    }
  }

  async function loadTeamAccounts() {
    const staff = currentRole !== 'system_admin';
    for (const name of ['accounts', 'email', 'verification']) $('#security-tab-' + name).hidden = staff;
    if (staff) return;
    try {
      const data = await api('admin/accounts');
      renderTeamAccounts(data);
    } catch (error) {
      accountsResult.textContent = error.message;
    }
  }

  registerForm.onsubmit = async (event) => {
    event.preventDefault();
    busy(registerForm, true);
    accountsResult.textContent = '';
    try {
      const values = Object.fromEntries(new FormData(registerForm));
      const created = await api('admin/accounts/invite', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      inviteLinkUrl.value = created.setupUrl;
      inviteLinkBox.hidden = false;
      registerForm.elements.email.value = '';
      registerForm.elements.password.value = '';
      accountsResult.textContent = `Created setup link for ${created.name} (${created.email}).`;
      await loadTeamAccounts();
    } catch (error) {
      accountsResult.textContent = error.message;
    } finally {
      busy(registerForm, false);
    }
  };

  $('#copy-invite-link').onclick = async () => {
    try {
      await navigator.clipboard.writeText(inviteLinkUrl.value);
      accountsResult.textContent = 'Setup link copied to clipboard.';
    } catch {
      inviteLinkUrl.select();
      accountsResult.textContent = 'Select and copy the setup link above.';
    }
  };

  async function load() {
    if (!securityHash()) {
      location.replace('/office.html#/office');
      return;
    }
    $('#auth').hidden = true;
    $('#logout').hidden = false;
    let session = {};
    try {
      session = await api('auth/session');
      csrf = session.csrf;
      currentRole = session.role || 'staff';
    } catch {}
    showFrame(session);
    const staff = currentRole !== 'system_admin';
    for (const name of ['accounts', 'email', 'verification']) $('#security-tab-' + name).hidden = staff;
    $('#account-security').hidden = false;
    openLinkedTab();
    if (staff) return;
    void loadInquiryVerification();
    void loadTeamAccounts();
    loadMail().catch(() => {
      $('#mail-result').textContent = 'Email settings could not load.';
      showProviderStatus();
    });
  }
  for (const [id, path] of [
    ['change-password', 'auth/password'],
    ['remove-mfa', 'auth/mfa/remove'],
  ]) {
    $('#' + id).addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      const values = Object.fromEntries(new FormData(form));
      if (id === 'change-password' && values.newPassword !== values.confirmation) {
        notice('New passwords do not match.');
        return;
      }
      busy(form, true);
      try {
        const result = await api(path, { method: 'POST', body: JSON.stringify(values) });
        form.reset();
        csrf = '';
        currentRole = 'staff';
        accountsTab.hidden = true;
        authStage('login');
        hideFrame();
        $('#logout').hidden = true;
        $('#auth').hidden = false;
        $('#login').hidden = false;
        $('#mfa').hidden = true;
        history.replaceState(null, '', '/admin');
        if (result.reenroll && result.stage === 'enroll') {
          showAuthenticatorChallenge(result, result.email);
          notice('Old app and recovery codes disconnected. Verify your replacement app to continue.');
        } else if (id === 'remove-mfa') {
          notice('Sign in to set up a replacement authenticator before returning to the back office.');
        } else {
          notice('Password changed. Sign in with your new password.');
        }
      } catch (error) {
        notice(error.message);
      } finally {
        busy(form, false);
      }
    });
  }
  if (!setupToken && !resetToken)
    api('auth/session')
      .then(async (s) => {
        csrf = s.csrf;
        currentRole = s.role || 'staff';
        await load();
      })
      .catch(() => {});
})();
