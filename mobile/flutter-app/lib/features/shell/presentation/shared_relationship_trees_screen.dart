import 'package:flutter/material.dart';
import 'package:myaaptha_mobile/core/config/app_config.dart';
import 'package:myaaptha_mobile/core/network/api_client.dart';
import 'package:myaaptha_mobile/core/network/myaaptha_api.dart';
import 'package:myaaptha_mobile/features/auth/data/session_refresher.dart';

/// Uses only the server's audience-filtered projection, never private owner rows.
class SharedRelationshipTreesScreen extends StatefulWidget {
  const SharedRelationshipTreesScreen({super.key, required this.api});
  final MyAapthaApi api;
  @override
  State<SharedRelationshipTreesScreen> createState() => _SharedTreesState();
}

class _SharedTreesState extends State<SharedRelationshipTreesScreen> {
  late final client = ApiClient(baseUrl: AppConfig.apiBaseUrl,
      accessTokenProvider: () => SessionRefresher.shared.accessToken(widget.api.session));
  String view = 'ALL', error = '';
  bool busy = false;
  List<dynamic> items = [];
  int? next;
  Map<String, dynamic>? tree;
  @override
  void initState() {super.initState();load();}
  Future<Map<String,dynamic>> get(String path) async {
    final r=await client.get(path);
    if(!r.isSuccess)throw Exception('Could not load shared trees. Please retry.');
    return Map<String,dynamic>.from(r.decodeJson() as Map);
  }
  Future<void> load({bool more=false}) async {
    setState(() {busy=true;error='';if(!more)tree=null;});
    try{final r=await get('/api/network/shared-trees?view=$view&afterId=${more?next:0}');
      if(mounted)setState(() {items=[if(more)...items,...r['items'] as List];next=r['nextCursor'] as int?;});
    }catch(e){if(mounted)setState(()=>error=e.toString());}
    finally{if(mounted)setState(()=>busy=false);}
  }
  Future<void> open(int id) async {
    if(tree?['owner']['id']==id){setState(()=>tree=null);return;}
    setState(() {busy=true;error='';tree=null;});
    try{final r=await get('/api/network/shared-trees/$id?publicOnly=${view=='PUBLIC'}');if(mounted)setState(()=>tree=r);}
    catch(e){if(mounted)setState(()=>error=e.toString());}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override
  Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('Shared trees')),body:ListView(padding:const EdgeInsets.all(16),children:[
    DropdownButtonFormField<String>(initialValue:view,decoration:const InputDecoration(labelText:'Show'),items:const [DropdownMenuItem(value:'ALL',child:Text('All shared trees')),DropdownMenuItem(value:'RELATIVES',child:Text('Relatives')),DropdownMenuItem(value:'FRIENDS',child:Text('Friends')),DropdownMenuItem(value:'PUBLIC',child:Text('Public'))],onChanged:busy?null:(v){setState(()=>view=v!);load();}),
    const Padding(padding:EdgeInsets.symmetric(vertical:12),child:Text('Read-only. Private contact details and hidden connections are excluded.')),
    OutlinedButton.icon(onPressed:busy?null:load,icon:const Icon(Icons.refresh),label:const Text('Refresh')),
    if(busy)const LinearProgressIndicator(),if(error.isNotEmpty)Text(error,semanticsLabel:error),
    if(!busy&&items.isEmpty)const Text('No shared trees in this view yet.'),
    for(final item in items)Card(child:Column(children:[ListTile(title:Text(item['owner']['displayName'] as String),subtitle:Text('${item['people']} shared people · ${item['audience']}'),trailing:Icon(tree?['owner']['id']==item['owner']['id']?Icons.expand_less:Icons.expand_more),onTap:busy?null:()=>open(item['owner']['id'] as int)),if(tree?['owner']['id']==item['owner']['id'])_SharedGraph(tree:tree!)])),
    if(next!=null)OutlinedButton(onPressed:busy?null:()=>load(more:true),child:const Text('Load more trees')),
  ]));
}

class _SharedGraph extends StatelessWidget {
 const _SharedGraph({required this.tree});
 final Map<String,dynamic> tree;
 @override
 Widget build(BuildContext context){
  final nodes=tree['nodes'] as List,edges=tree['edges'] as List;
  final people=<int,Map>{tree['owner']['id'] as int:tree['owner'] as Map,for(final n in nodes)n['person']['id'] as int:n['person'] as Map};
  final levels=<int,int>{tree['owner']['id'] as int:0},queue=[tree['owner']['id'] as int];
  for(var i=0;i<queue.length;i++){for(final e in edges){final from=e['from'] as int,to=e['to'] as int,delta=e['kind']=='PARENT'||e['kind']=='CONNECTION'?1:0;final int? target=from==queue[i]?to:to==queue[i]?from:null;if(target!=null&&!levels.containsKey(target)){levels[target]=levels[queue[i]]!+(from==queue[i]?delta:-delta);queue.add(target);}}}
  final rows=<int,List<int>>{};for(final id in people.keys){rows.putIfAbsent(levels[id]??0,()=>[]).add(id);}
  final min=rows.keys.reduce((a,b)=>a<b?a:b),max=rows.keys.reduce((a,b)=>a>b?a:b),columns=rows.values.map((r)=>r.length).reduce((a,b)=>a>b?a:b);
  final width=(columns*200+60).toDouble().clamp(660.0,double.infinity),height=((max-min+1)*160+60).toDouble().clamp(300.0,double.infinity),positions=<int,Offset>{};
  for(final entry in rows.entries){entry.value.sort();for(var i=0;i<entry.value.length;i++){positions[entry.value[i]]=Offset((width-entry.value.length*200)/2+i*200+15,(entry.key-min)*160+30);}}
  return SizedBox(height:450,child:InteractiveViewer(constrained:false,boundaryMargin:const EdgeInsets.all(20),minScale:.25,maxScale:2,child:SizedBox(width:width,height:height,child:Stack(children:[Positioned.fill(child:CustomPaint(painter:_SharedLines(edges,positions))),for(final entry in people.entries)Positioned(left:positions[entry.key]!.dx,top:positions[entry.key]!.dy,width:170,height:100,child:Card(child:InkWell(onTap:()=>showModalBottomSheet<void>(context:context,showDragHandle:true,builder:(c)=>SafeArea(child:Padding(padding:const EdgeInsets.all(20),child:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.start,children:[Text(entry.value['displayName'] as String,style:Theme.of(c).textTheme.titleLarge),const SizedBox(height:12),Text('Tree owner: ${tree['owner']['displayName']}'),Text('Gender: ${entry.value['gender']??'Not specified'}'),Text(entry.value['accountStatus']=='ACTIVE'?'Joined':'Not joined yet'),const Text('Contact details are private.')])))),child:Padding(padding:const EdgeInsets.all(8),child:Column(children:[Icon(Icons.person,color:entry.value['gender']=='MALE'?Colors.blue:entry.value['gender']=='FEMALE'?Colors.pink:Colors.blueGrey),Text(entry.value['displayName'] as String,maxLines:2,overflow:TextOverflow.ellipsis,textAlign:TextAlign.center),Text(entry.key==tree['owner']['id']?'Tree owner':nodes.firstWhere((n)=>n['person']['id']==entry.key)['relationship'] as String,style:Theme.of(context).textTheme.labelSmall)])))))]))));
 }
}
class _SharedLines extends CustomPainter {
 _SharedLines(this.edges,this.positions);final List edges;final Map<int,Offset> positions;
 @override
 void paint(Canvas canvas,Size size){for(final e in edges){final a=positions[e['from']],b=positions[e['to']];if(a==null||b==null)continue;final from=a+const Offset(85,50),to=b+const Offset(85,50);final p=Paint()..color=e['kind']=='PARTNER'?Colors.pink:Colors.blueGrey..strokeWidth=2..style=PaintingStyle.stroke;canvas.drawLine(from,to,p);if(e['kind']=='PARTNER'){final t=TextPainter(text:const TextSpan(text:'♥',style:TextStyle(color:Colors.pink,fontSize:18)),textDirection:TextDirection.ltr)..layout();t.paint(canvas,Offset((from.dx+to.dx)/2,(from.dy+to.dy)/2-20));}}}
 @override
 bool shouldRepaint(covariant _SharedLines old)=>old.edges!=edges||old.positions!=positions;
}
