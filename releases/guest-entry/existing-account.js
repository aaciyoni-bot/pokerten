  function CodeLogin({loading = false}) {
    const [loginId, setLoginId] = useState(''), [pin, setPin] = useState('');
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const lock = useRef(false);
    async function submit(event) {
      event.preventDefault();
      if (loading || lock.current) return;
      const id = loginId.trim().toUpperCase();
      if (!/^P\d{9}$/.test(id)) return setError('Enter a player ID starting with P followed by 9 digits.');
      if (!/^\d{8,12}$/.test(pin)) return setError('Your personal code must contain 8–12 digits.');
      lock.current = true;
      setBusy(true);
      setError('');
      try {
        const result = await withTimeout(root.fb.fx('pkPinLogin', {loginId: id, pin}));
        await withTimeout(root.fb.signInCode(result.token));
        setPin('');
      } catch (e) {
        setError(errorText(e));
      } finally {
        lock.current = false;
        setBusy(false);
      }
    }
    return h('form', {onSubmit: submit, dir: 'ltr', className: 'space-y-3 text-left', 'aria-label': 'Existing account sign-in'},
      field('Player ID', loginId, setLoginId, {dir: 'ltr', maxLength: 10, autoComplete: 'username', placeholder: 'P123456789'}),
      field('Personal code', pin, setPin, {type: 'password', inputMode: 'numeric', minLength: 8, maxLength: 12, autoComplete: 'current-password'}),
      error && h('p', {role: 'alert', className: 'auth-error'}, error),
      h('button', {type: 'submit', disabled: busy || loading, className: buttonClass}, busy || loading ? 'Signing in…' : 'Sign in'));
  }
