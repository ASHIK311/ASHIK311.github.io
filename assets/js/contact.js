/**
 * Accessible Contact Form Validation & ARIA Synchronization (contact.html)
 * Follows modern-web-guidance: :user-invalid post-interaction validation,
 * dynamic aria-describedby error linking via data-error, single polite live-region
 * announcer, and WeakMap fallback for older browsers lacking :user-invalid.
 */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('portfolio-contact-form');
    const banner = document.getElementById('form-status-banner');
    const msgField = document.getElementById('sender-message');
    const charCount = document.getElementById('char-count');
    if (!form) return;

    // Live character counter for message textarea
    if (msgField && charCount) {
      const updateCount = () => {
        charCount.textContent = `${msgField.value.length} / 1000`;
      };
      msgField.addEventListener('input', updateCount);
      updateCount();
    }

    // Link data-error into aria-describedby ONLY while field is invalid
    const linkError = (el, shown) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    // Single polite live region for screen-reader error announcement
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.classList.add('visually-hidden');
    document.body.append(announcer);
    let announceTimer = 0;
    let announcedField = null;

    const spokenText = (node) => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
        n.replaceWith(`${n.getAttribute('aria-label')}: `);
      });
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };

    const announceError = (el) => {
      const error = document.getElementById(el.dataset.error);
      if (!error) return;
      const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
      clearTimeout(announceTimer);
      announcer.textContent = '';
      announcedField = el;
      announceTimer = setTimeout(() => {
        announcer.textContent = label + spokenText(error);
      }, 500);
    };

    const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports('selector(:user-invalid)');
    const flagged = new WeakSet();
    const announced = new WeakSet();
    const dirtyState = new WeakMap();

    const syncAria = (el, shouldAnnounce = false) => {
      if (!el.matches?.('input, select, textarea')) return;
      const invalid = supportsUserInvalid
        ? el.matches(':user-invalid')
        : el.classList.contains('user-invalid-fallback');

      if (invalid) {
        if (shouldAnnounce && !announced.has(el)) {
          announceError(el);
          announced.add(el);
        }
        el.setAttribute('aria-invalid', 'true');
        linkError(el, true);
        flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          clearTimeout(announceTimer);
          announcer.textContent = '';
        }
      }
    };

    // Start every form field explicitly at aria-invalid="false"
    form.querySelectorAll('input, select, textarea').forEach((el) => {
      el.setAttribute('aria-invalid', 'false');
    });

    if (supportsUserInvalid) {
      form.addEventListener('blur', (e) => syncAria(e.target, true), true);
      form.addEventListener('input', (e) => {
        if (e.target.hasAttribute('aria-invalid')) syncAria(e.target);
      });
      form.addEventListener('change', (e) => syncAria(e.target, true), true);
      form.addEventListener(
        'invalid',
        (e) => {
          announced.add(e.target);
          syncAria(e.target);
        },
        true
      );
    } else {
      // WeakMap fallback when :user-invalid is unsupported
      const updateFallback = (input, shouldAnnounce) => {
        const isValid = input.validity.valid;
        input.classList.toggle('user-invalid-fallback', !isValid);
        input.classList.toggle('user-valid-fallback', isValid);
        syncAria(input, shouldAnnounce);
      };

      form.addEventListener(
        'invalid',
        (e) => {
          announced.add(e.target);
          dirtyState.set(e.target, { hasInteracted: true, hasBlurred: true });
          updateFallback(e.target, false);
        },
        true
      );
      form.addEventListener('input', (e) => {
        if (!e.target.checkValidity) return;
        const st = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
        st.hasInteracted = true;
        dirtyState.set(e.target, st);
        if (st.hasBlurred) updateFallback(e.target, false);
      });
      form.addEventListener('change', (e) => {
        if (!e.target.checkValidity) return;
        const st = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
        st.hasInteracted = true;
        dirtyState.set(e.target, st);
        updateFallback(e.target, true);
      });
      form.addEventListener(
        'blur',
        (e) => {
          if (!e.target.checkValidity) return;
          const st = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
          st.hasBlurred = true;
          dirtyState.set(e.target, st);
          if (st.hasInteracted) updateFallback(e.target, true);
        },
        true
      );
    }

    form.addEventListener('reset', () => {
      if (banner) banner.hidden = true;
      setTimeout(() => {
        form.querySelectorAll('input, select, textarea').forEach((el) => {
          dirtyState.delete(el);
          el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
          syncAria(el, false);
        });
        if (charCount) charCount.textContent = '0 / 1000';
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;

      const data = new FormData(form);
      const name = String(data.get('sender_name') || '').trim();
      const email = String(data.get('sender_email') || '').trim();
      const subject = String(data.get('subject') || '').trim();
      const channel = String(data.get('contact_channel') || '').trim();
      const inquiry = String(data.get('inquiry_type') || '').trim();
      const topics = data.getAll('topics').join(', ') || 'General Discussion';
      const message = String(data.get('message') || '').trim();

      const mailtoBody = encodeURIComponent(
        `Name: ${name}\nEmail: ${email}\nInquiry: ${inquiry}\nTopics: ${topics}\nPreferred Channel: ${channel}\n\nMessage:\n${message}`
      );
      const mailtoHref = `mailto:ashiknakib25@gmail.com?subject=${encodeURIComponent(`[Portfolio] ${subject}`)}&body=${mailtoBody}`;

      if (banner) {
        banner.hidden = false;
        banner.innerHTML =
          `<strong>Message Prepared Successfully!</strong> Thank you, <strong>${escapeHtml(name)}</strong>. ` +
          `Your <em>${escapeHtml(inquiry)}</em> inquiry regarding <em>${escapeHtml(subject)}</em> passed client-side validation. ` +
          `<br><a href="${mailtoHref}" style="color: var(--accent-primary); text-decoration: underline; font-weight: 700;">Click here to launch your email client directly →</a>`;
      }
    });

    function escapeHtml(str) {
      return str.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }
  });
})();
