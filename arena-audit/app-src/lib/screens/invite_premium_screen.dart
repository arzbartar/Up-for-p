import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import '../api.dart';
import '../i18n.dart';
import '../theme.dart';

/// Invite & Premium screen:
///  - Show the user's invite code + share button (referral growth loop —
///    invitees must install the app and register with this code).
///  - Active-referral progress bar: 10 active referrals → 1 month premium
///    (unlocks 18+ channels).
///  - Crypto payment: $2 → 3 months premium; user sends the payment and
///    submits the txid; admin approves in the panel.
class InvitePremiumScreen extends StatefulWidget {
  final AppLocale locale;
  const InvitePremiumScreen({super.key, required this.locale});
  @override
  State<InvitePremiumScreen> createState() => _InvitePremiumScreenState();
}

class _InvitePremiumScreenState extends State<InvitePremiumScreen> {
  Map<String, dynamic>? _me;
  Map<String, dynamic>? _pay;
  String? _error;
  final _txController = TextEditingController();
  String _selectedWallet = 'usdt';
  bool _sending = false;
  String? _sendMsg;
  late final S s = S(widget.locale.code);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final me = await Api.me();
      Map<String, dynamic>? pay;
      try {
        pay = await Api.premiumInfo();
      } catch (_) {}
      if (!mounted) return;
      setState(() { _me = me; _pay = pay; _error = null; });
    } catch (e) {
      if (!mounted) return;
      setState(() { _error = e.toString(); });
    }
  }

  Future<void> _shareCode() async {
    final code = _me?['invite_code'] as String? ?? '';
    if (code.isEmpty) return;
    await Share.share(
        '📺 Arena Live — watch live sports FREE\n\n'
        'Install the app and sign up with my invite code: $code\n'
        'https://arenalive.ir');
  }

  Future<void> _submitTx() async {
    final tx = _txController.text.trim();
    if (tx.length < 6) {
      setState(() => _sendMsg = 'Enter the transaction hash (txid).');
      return;
    }
    setState(() { _sending = true; _sendMsg = null; });
    try {
      await Api.submitPayment(txRef: tx, wallet: _selectedWallet);
      if (!mounted) return;
      setState(() {
        _sendMsg = '✅ Submitted! We will review your payment shortly.';
        _txController.clear();
      });
      _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _sendMsg = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = _me;
    return Scaffold(
      appBar: AppBar(title: Text('Invite & Premium',
          style: TextStyle(color: Colors.white, fontSize: 16))),
      body: me == null && _error == null
          ? const Center(child: CircularProgressIndicator(color: AT.accent))
          : _error != null
              ? Center(child: Text('Please sign in first', style: TextStyle(color: Colors.white54)))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    // ── Premium status card ──
                    _card(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Icon(me?['premium'] == true ? Icons.workspace_premium : Icons.lock_outline,
                            color: me?['premium'] == true ? AT.amber : AT.textFaint, size: 22),
                        const SizedBox(width: 8),
                        Text(me?['premium'] == true ? 'Premium is ACTIVE' : 'Free plan',
                            style: const TextStyle(color: AT.text, fontSize: 16, fontWeight: FontWeight.bold)),
                      ]),
                      if (me?['premium'] == true && (me?['plan_expires_at'] as String?)?.isNotEmpty == true) ...[
                        const SizedBox(height: 6),
                        Text('Valid until ${_fmtDate(me?['plan_expires_at'] as String)}',
                            style: const TextStyle(color: AT.textDim, fontSize: 13)),
                      ],
                      const SizedBox(height: 6),
                      const Text('Premium unlocks 18+ channels.',
                          style: TextStyle(color: AT.textFaint, fontSize: 12.5)),
                    ])),
                    const SizedBox(height: 14),
                    // ── Referral card ──
                    _card(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('Invite friends — get Premium FREE',
                          style: TextStyle(color: AT.text, fontSize: 16, fontWeight: FontWeight.bold)),
                      const SizedBox(height: 6),
                      const Text('Your friends install the app and sign up with YOUR code. '
                          'When 10 of them stay active, you get 1 month of Premium.',
                          style: TextStyle(color: AT.textDim, fontSize: 13, height: 1.5)),
                      const SizedBox(height: 14),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        decoration: BoxDecoration(
                          color: AT.bg,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AT.accent.withOpacity(0.4)),
                        ),
                        child: Row(children: [
                          Expanded(child: Text(me?['invite_code'] as String? ?? '—',
                              style: const TextStyle(
                                  color: AT.accentLight, fontSize: 20,
                                  fontWeight: FontWeight.bold, letterSpacing: 2))),
                          IconButton(
                            icon: const Icon(Icons.copy, color: AT.textDim, size: 20),
                            onPressed: () => _copy(context, me?['invite_code'] as String? ?? ''),
                          ),
                        ]),
                      ),
                      const SizedBox(height: 12),
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: _shareCode,
                          icon: const Icon(Icons.share, size: 18),
                          label: const Text('Share invite code',
                              style: TextStyle(fontWeight: FontWeight.bold)),
                        ),
                      ),
                      const SizedBox(height: 16),
                      // Progress
                      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                        const Text('Active referrals',
                            style: TextStyle(color: AT.textDim, fontSize: 12.5)),
                        Text('${me?['active_referrals'] ?? 0} / ${me?['referral_target'] ?? 10}',
                            style: const TextStyle(color: AT.accentLight, fontSize: 12.5, fontWeight: FontWeight.bold)),
                      ]),
                      const SizedBox(height: 8),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(6),
                        child: LinearProgressIndicator(
                          value: ((me?['active_referrals'] ?? 0) as num) /
                              (((me?['referral_target'] ?? 10) as num) == 0 ? 1 : (me?['referral_target'] ?? 10) as num),
                          minHeight: 10,
                          backgroundColor: AT.cardBorder,
                          valueColor: const AlwaysStoppedAnimation(AT.accent),
                        ),
                      ),
                    ])),
                    const SizedBox(height: 14),
                    // ── Crypto payment card ──
                    _card(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('Or pay with crypto',
                          style: TextStyle(color: AT.text, fontSize: 16, fontWeight: FontWeight.bold)),
                      const SizedBox(height: 6),
                      Text('Send \$${_pay?['price_usd'] ?? '2'} → get 3 months Premium. '
                          'After paying, submit the transaction hash here and we will activate it.',
                          style: const TextStyle(color: AT.textDim, fontSize: 13, height: 1.5)),
                      const SizedBox(height: 12),
                      ...((_pay?['wallets'] as Map<String, dynamic>?) ?? {}).entries.map((e) => Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: GestureDetector(
                          onTap: () => _copy(context, e.value as String),
                          child: Container(
                            width: double.infinity,
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                            decoration: BoxDecoration(
                              color: AT.bg,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: AT.cardBorder),
                            ),
                            child: Row(children: [
                              Text(e.key.toUpperCase(),
                                  style: const TextStyle(color: AT.textFaint, fontSize: 11, fontWeight: FontWeight.bold)),
                              const SizedBox(width: 10),
                              Expanded(child: Text(e.value as String,
                                  maxLines: 1, overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(color: AT.textDim, fontSize: 12))),
                              const Icon(Icons.copy, size: 15, color: AT.textGhost),
                            ]),
                          ),
                        ),
                      )),
                      const SizedBox(height: 6),
                      if (((_pay?['wallets'] as Map<String, dynamic>?) ?? {}).isNotEmpty) ...[
                        Wrap(
                          spacing: 8,
                          children: ((_pay?['wallets'] as Map<String, dynamic>).keys)
                              .map((w) => ChoiceChip(
                                  label: Text(w.toUpperCase()),
                                  selected: _selectedWallet == w,
                                  selectedColor: AT.accent,
                                  labelStyle: TextStyle(
                                      color: _selectedWallet == w ? Colors.white : AT.textDim),
                                  onSelected: (_) => setState(() => _selectedWallet = w)))
                              .toList(),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: _txController,
                          style: const TextStyle(color: AT.text, fontSize: 13),
                          decoration: const InputDecoration(
                            hintText: 'Transaction hash (txid)',
                            hintStyle: TextStyle(color: AT.textGhost, fontSize: 13),
                          ),
                        ),
                        const SizedBox(height: 10),
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton.icon(
                            onPressed: _sending ? null : _submitTx,
                            icon: _sending
                                ? const SizedBox(width: 16, height: 16,
                                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                                : const Icon(Icons.payment, size: 18),
                            label: const Text('Submit payment',
                                style: TextStyle(fontWeight: FontWeight.bold)),
                          ),
                        ),
                        if (_sendMsg != null) ...[
                          const SizedBox(height: 8),
                          Text(_sendMsg!, style: const TextStyle(color: AT.textDim, fontSize: 12.5)),
                        ],
                        // Previous requests
                        if (((_pay?['requests'] as List?) ?? []).isNotEmpty) ...[
                          const SizedBox(height: 12),
                          const Text('Your payments',
                              style: TextStyle(color: AT.textFaint, fontSize: 11, fontWeight: FontWeight.bold)),
                          ...((_pay?['requests'] as List).take(5).map((r) => Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Row(children: [
                              Expanded(child: Text((r as Map)['tx_ref'] as String,
                                  maxLines: 1, overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(color: AT.textGhost, fontSize: 11))),
                              Text((r)['status'] as String,
                                  style: TextStyle(
                                      color: (r)['status'] == 'approved' ? AT.ok : AT.textFaint,
                                      fontSize: 11, fontWeight: FontWeight.bold)),
                            ]),
                          ))),
                        ],
                      ],
                    ])),
                    const SizedBox(height: 30),
                  ],
                ),
    );
  }

  Widget _card({required Widget child}) => Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            begin: Alignment.topLeft, end: Alignment.bottomRight,
            colors: [AT.card, AT.surface]),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AT.cardBorder),
        ),
        child: child,
      );

  void _copy(BuildContext context, String text) {
    Clipboard.setData(ClipboardData(text: text));
    ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Copied'), backgroundColor: AT.card, duration: Duration(seconds: 1)));
  }

  String _fmtDate(String iso) {
    try {
      final t = DateTime.parse(iso).toLocal();
      return '${t.year}/${t.month.toString().padLeft(2, '0')}/${t.day.toString().padLeft(2, '0')}';
    } catch (_) {
      return iso;
    }
  }
}
