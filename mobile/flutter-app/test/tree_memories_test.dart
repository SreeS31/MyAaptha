import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/core/network/myaaptha_api.dart';
import 'package:myaaptha_mobile/features/auth/models/auth_models.dart';
import 'package:myaaptha_mobile/features/shell/presentation/tree_memories.dart';

class MemoryApi extends MyAapthaApi {
  MemoryApi() : super(AuthTokenBundle(tokenType: 'Bearer', accessToken: 'test',
      refreshToken: 'test', expiresIn: 900));
  final posts = <String>[];
  bool retry = true;

  @override
  Future<List<Map<String, dynamic>>> personMemories(int personId) async => [];

  @override
  Future<Map<String, dynamic>> savePersonMemory(int personId, String note,
      {int? treeOwnerId, Uint8List? bytes, String? fileName}) async {
    expect(personId, 12);
    expect(treeOwnerId, 4);
    if (retry) {
      retry = false;
      throw Exception('Please retry');
    }
    return {'id': 3, 'note': note};
  }

  @override
  Future<void> createSocialPost(String caption, String audience,
      {int? circleId, Uint8List? bytes, String? fileName}) async {
    posts.add('$audience $caption');
  }
}

void main() {
  testWidgets('retry keeps the draft and sharing requires an explicit audience', (tester) async {
    final api = MemoryApi();
    await tester.pumpWidget(MaterialApp(home: TreeMemories(
        api: api, personId: 12, name: 'Asha', ownerId: 4)));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Picnic');
    await tester.tap(find.text('Save privately'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Please retry'), findsOneWidget);
    expect(find.text('Picnic'), findsOneWidget);
    await tester.tap(find.text('Save privately'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Share memory'));
    await tester.pumpAndSettle();
    expect(api.posts, isEmpty);
    await tester.tap(find.text('Share with Relatives'));
    await tester.pumpAndSettle();
    expect(api.posts, ['RELATIVES Memory of Asha\nPicnic']);
  });
}
