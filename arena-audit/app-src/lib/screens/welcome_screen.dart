import 'package:flutter/material.dart';
import '../api.dart';
import '../i18n.dart';

/// First-launch language picker + Sign in / Sign up gate.
/// App is free to browse after signing in; streams require an account.
class WelcomeScreen extends StatefulWidget {
  final VoidCallback onDone;
  const WelcomeScreen({super.key, required this.onDone});
  @override
  State<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends State<WelcomeScreen> {
  AppLocale _locale = AppLocale.en;
  bool _picked = false;
  late S s;

  @override
  void initState() {
    super.initState();
    s = const S('en');
  }

  @override
  Widget build(BuildContext context) {
    if (!_picked) return _languagePicker();
    return _authForm();
  }

  Widget _languagePicker() {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Icon(Icons.sports_soccer, size: 72, color: Color(0xFF16A34A)),
              const SizedBox(height: 12),
              const Text('Arena Live', textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: Colors.white)),
              const SizedBox(height: 40),
              ...AppLocale.all.map((l) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        side: BorderSide(
                            color: _locale.code == l.code ? const Color(0xFF16A34A) : Colors.white24),
                        backgroundColor:
                            _locale.code == l.code ? const Color(0xFF16A34A).withOpacity(0.12) : null,
                      ),
                      onPressed: () => setState(() => _locale = l),
                      child: Text('${l.flag}  ${l.name}',
                          style: const TextStyle(fontSize: 16, color: Colors.white)),
                    ),
                  )),
              const SizedBox(height: 16),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF16A34A),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                onPressed: () {
                  s = S(_locale.code);
                  Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) => Directionality(
                          textDirection: _locale.rtl ? TextDirection.rtl : TextDirection.ltr,
                          child: AuthGateScreen(locale: _locale, onDone: widget.onDone))));
                },
                child: Text('Continue  ·  ${_locale.name}',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _authForm() => const SizedBox.shrink();
}

/// Sign in / Sign up — required before watching streams.
class AuthGateScreen extends StatefulWidget {
  final AppLocale locale;
  final VoidCallback onDone;
  const AuthGateScreen({super.key, required this.locale, required this.onDone});
  @override
  State<AuthGateScreen> createState() => _AuthGateScreenState();
}

class _AuthGateScreenState extends State<AuthGateScreen> {
  // TV: D-pad focus ordering works only if every control is focusable —
  // explicit "Next" buttons next to each field make field-hopping possible
  // on remote-only devices where the IME's Enter action is unreliable.
  final FocusNode _userFocus = FocusNode();
  final FocusNode _passFocus = FocusNode();
  final FocusNode _inviteFocus = FocusNode();
  final FocusNode _nextUserFocus = FocusNode();
  final FocusNode _nextPassFocus = FocusNode();
  final FocusNode _submitFocus = FocusNode();


  final _user = TextEditingController();
  final _pass = TextEditingController();
  final _invite = TextEditingController();
  bool _isRegister = false;
  bool _busy = false;
  String? _error;
  late final S s = S(widget.locale.code);

  Future<void> _submit() async {
    if (_user.text.trim().isEmpty || _pass.text.isEmpty || (_isRegister && _invite.text.trim().isEmpty)) {
      setState(() => _error = s.t('invalid_inputs'));
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      if (_isRegister) {
        await Api.register(_user.text.trim(), _pass.text, _invite.text.trim());
      } else {
        await Api.login(_user.text.trim(), _pass.text);
      }
      if (!mounted) return;
      widget.onDone();
    } catch (e) {
      setState(() { _error = e.toString().replaceFirst('Exception: ', ''); _busy = false; });
    }
  }

  @override
  void dispose() {
    for (final f in [_userFocus, _passFocus, _inviteFocus, _nextUserFocus, _nextPassFocus, _submitFocus]) {
      f.dispose();
    }
    super.dispose();
  }

  /// Round D-pad-friendly button beside each field (TV remote "next").
  Widget _fieldNextButton({required IconData icon, required FocusNode focus, required VoidCallback onFocus}) {
    return SizedBox(
      width: 48, height: 48,
      child: Focus(
        focusNode: focus,
        child: Builder(
          builder: (ctx) {
            final has = Focus.of(ctx).hasFocus;
            return GestureDetector(
              onTap: onFocus,
              child: Container(
                decoration: BoxDecoration(
                  color: has ? const Color(0xFF8B5CF6) : Colors.white.withOpacity(0.08),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: has ? const Color(0xFFA78BFA) : Colors.white.withOpacity(0.15), width: 2),
                ),
                child: Icon(icon, color: Colors.white, size: 22),
              ),
            );
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_isRegister ? s.t('sign_up') : s.t('sign_in'),
          style: const TextStyle(color: Colors.white))),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(children: [
              Expanded(
                child: TextField(
                  controller: _user,
                  focusNode: _userFocus,
                  textInputAction: TextInputAction.next,
                  onSubmitted: (_) => _passFocus.requestFocus(),
                  decoration: InputDecoration(labelText: s.t('username'),
                      border: const OutlineInputBorder(), labelStyle: const TextStyle(color: Colors.white54)),
                  style: const TextStyle(color: Colors.white),
                ),
              ),
              const SizedBox(width: 10),
              // TV helper: explicit "next field" button beside the input.
              _fieldNextButton(icon: Icons.arrow_downward, focus: _nextUserFocus,
                  onFocus: () => _passFocus.requestFocus()),
            ]),
            const SizedBox(height: 12),
            Row(children: [
              Expanded(
                child: TextField(
                  controller: _pass,
                  focusNode: _passFocus,
                  obscureText: true,
                  textInputAction: _isRegister ? TextInputAction.next : TextInputAction.done,
                  onSubmitted: (_) {
                    if (_isRegister) {
                      _inviteFocus.requestFocus();
                    } else {
                      FocusScope.of(context).unfocus();
                      _submit();
                    }
                  },
                  decoration: InputDecoration(labelText: s.t('password'),
                      border: const OutlineInputBorder(), labelStyle: const TextStyle(color: Colors.white54)),
                  style: const TextStyle(color: Colors.white),
                ),
              ),
              const SizedBox(width: 10),
              _fieldNextButton(
                  icon: _isRegister ? Icons.arrow_downward : Icons.check,
                  focus: _nextPassFocus,
                  onFocus: () {
                    if (_isRegister) {
                      _inviteFocus.requestFocus();
                    } else {
                      FocusScope.of(context).unfocus();
                      _submit();
                    }
                  }),
            ]),
            if (_isRegister) ...[
              const SizedBox(height: 12),
              Row(children: [
                Expanded(
                  child: TextField(
                    controller: _invite,
                    focusNode: _inviteFocus,
                    textInputAction: TextInputAction.done,
                    onSubmitted: (_) {
                      FocusScope.of(context).unfocus();
                      _submit();
                    },
                    decoration: InputDecoration(labelText: s.t('invite_code'),
                        border: const OutlineInputBorder(), labelStyle: const TextStyle(color: Colors.white54)),
                    style: const TextStyle(color: Colors.white),
                  ),
                ),
                const SizedBox(width: 10),
                _fieldNextButton(icon: Icons.check, focus: _submitFocus,
                    onFocus: () { FocusScope.of(context).unfocus(); _submit(); }),
              ]),
            ],
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: const TextStyle(color: Colors.redAccent), textAlign: TextAlign.center),
            ],
            const SizedBox(height: 20),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF16A34A),
                padding: const EdgeInsets.symmetric(vertical: 14)),
              onPressed: _busy ? null : _submit,
              child: _busy
                  ? const SizedBox(height: 20, width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : Text(_isRegister ? s.t('sign_up') : s.t('sign_in'),
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            ),
            const SizedBox(height: 12),
            TextButton(
              onPressed: () => setState(() => _isRegister = !_isRegister),
              child: Text(_isRegister ? s.t('have_account') : s.t('no_account'),
                  style: const TextStyle(color: Colors.white54)),
            ),
          ],
        ),
      ),
    );
  }
}
