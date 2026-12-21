import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/shell/presentation/voice_flow.dart';

void main() {
  test('wake prefix, missing name, visibility and one explicit approval', () {
    final flow = VoiceFlow();
    expect(flow.hear('Hey MyAaptha, add my mother.'), VoiceAction.ask);
    expect(flow.step, VoiceStep.name);
    flow.hear('confirm');
    expect(flow.step, VoiceStep.name);
    flow.hear('Sita Rao');
    expect(flow.prompt, contains('Sita Rao'));
    expect(flow.prompt, contains('relatives'));
    expect(flow.hear('yes'), VoiceAction.ask);
    expect(flow.hear('do not confirm'), VoiceAction.ask);
    expect(flow.hear('Confirm.'), VoiceAction.save);
    expect(flow.hear('confirm'), VoiceAction.cancel);
  });
  test('child needs explicit other parent decision', () {
    final flow = VoiceFlow();
    flow.hear('add my son named Ravi');
    expect(flow.step, VoiceStep.parent);
    expect(flow.hear('confirm'), VoiceAction.ask);
    flow.hear('unknown');
    expect(flow.step, VoiceStep.review);
    expect(flow.hear('cancel'), VoiceAction.cancel);
    expect(flow.hear('confirm'), VoiceAction.cancel);
  });
  test('role and name are separate required fields', () {
    final flow = VoiceFlow();
    flow.hear('add a relation');
    flow.hear('delete everything');
    expect(flow.step, VoiceStep.relation);
    flow.hear('sister');
    flow.hear('Anu');
    expect(flow.relation, 'Sister');
    expect(flow.step, VoiceStep.review);
  });
  test('memory requires identity resolution and note before review', () {
    final flow = VoiceFlow();
    flow.hear('add a photo');
    expect(flow.hear('Ravi'), VoiceAction.resolve);
    expect(flow.resolved(4), VoiceAction.photo);
    expect(flow.hear('confirm'), VoiceAction.ask);
    flow.hear('Trip to Hyderabad.');
    expect(flow.note, 'Trip to Hyderabad.');
    expect(flow.prompt, contains('private'));
    expect(flow.hear('confirm'), VoiceAction.save);
  });
  test('read actions cannot write', () {
    final flow = VoiceFlow();
    flow.hear('read memories');
    expect(flow.hear('Sam'), VoiceAction.resolve);
    expect(flow.resolved(12), VoiceAction.read);
    expect(flow.hear('confirm'), VoiceAction.cancel);
    expect(VoiceFlow().hear('upcoming birthdays'), VoiceAction.birthdays);
    expect(VoiceFlow().hear('open calendar'), VoiceAction.navigate);
    expect(VoiceFlow().hear('send my photos'), VoiceAction.ask);
  });
}
