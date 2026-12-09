import importlib.util
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import json
import unittest
from unittest.mock import patch
import uuid

spec=importlib.util.spec_from_file_location('work_connector',Path(__file__).with_name('remote_work_connector.py'))
connector=importlib.util.module_from_spec(spec);spec.loader.exec_module(connector)

class RemoteWorkConnectorTest(unittest.TestCase):
 def setUp(self):
  self.id=str(uuid.uuid4());self.message={'id':self.id,'text':'Fix arrows; $(do not execute as shell)','taskKey':''};self.state={'base':connector.BASE,'token':'synthetic','thread':str(uuid.uuid4()),'workspace':str(connector.ROOT),'codex':'test-codex'}
  self.journal=sqlite3.connect(':memory:');self.journal.execute('CREATE TABLE delivery(id TEXT PRIMARY KEY,state TEXT NOT NULL)');self.receipts=[]
 def transport(self,base,path,data,token=None):
  if path.endswith('/poll'):return self.message
  self.receipts.append(data);return {'saved':True}
 def test_success_invokes_once_and_retry_only_resends_receipt(self):
  calls=[]
  def dispatch(state,message):calls.append(message);return 'QUEUED_IN_CODEX'
  connector.once(self.state,self.journal,self.transport,dispatch);connector.once(self.state,self.journal,self.transport,dispatch)
  self.assertEqual(len(calls),1);self.assertEqual(self.receipts,[{'state':'QUEUED_IN_CODEX'}]*2)
 def test_crash_marker_requires_attention_without_retrying_codex(self):
  self.journal.execute('INSERT INTO delivery VALUES(?,?)',(self.id,'ATTEMPTED'));self.journal.commit()
  def dispatch(*_):raise AssertionError('Must not repeat')
  connector.once(self.state,self.journal,self.transport,dispatch);self.assertEqual(self.receipts,[{'state':'NEEDS_ATTENTION'}])
 def test_timeout_does_not_repeat_potentially_queued_work(self):
  calls=[]
  def dispatch(*_):calls.append(1);raise subprocess.TimeoutExpired('codex',45)
  connector.once(self.state,self.journal,self.transport,dispatch);connector.once(self.state,self.journal,self.transport,dispatch)
  self.assertEqual(len(calls),1);self.assertEqual(self.receipts[-1],{'state':'NEEDS_ATTENTION'})
 def test_receipt_network_failure_is_retried_before_poll_without_reexecuting(self):
  calls=[];attempts=[]
  def transport(base,path,data,token=None):
   if path.endswith('/poll'):return self.message if not calls else {'waiting':True}
   attempts.append(data)
   if len(attempts)==1:raise OSError('synthetic lost receipt')
   return {'saved':True}
  def dispatch(*_):calls.append(1);return 'QUEUED_IN_CODEX'
  with self.assertRaises(OSError):connector.once(self.state,self.journal,transport,dispatch)
  connector.once(self.state,self.journal,transport,dispatch)
  self.assertEqual(len(calls),1);self.assertEqual(len(attempts),2);self.assertEqual(self.journal.execute('SELECT count(*) FROM pending_receipts').fetchone()[0],0)
 def test_resume_warning_never_reports_started(self):
  with patch.object(connector,'validate_context',return_value=self.state):
   def execute(args,**kwargs):
    self.assertFalse(kwargs['shell']);self.assertEqual(args[args.index('--message')+1],connector.prompt_for(self.message));return subprocess.CompletedProcess(args,0,'queued','WARNING: resume failed')
   self.assertEqual(connector.deliver(self.state,self.message,execute),'NEEDS_ATTENTION')
 def test_wrong_origin_and_outside_endpoint_are_rejected(self):
  for origin in ['http://host','https://user:secret@host','https://host/path','https://host?token=bad']:
   with self.assertRaises(ValueError):connector.request(origin,'/api/work-connector/poll',{})
  with self.assertRaises(ValueError):connector.request(connector.BASE,'/api/admin/access',{})
 def test_unexpected_thread_or_checkout_is_rejected(self):
  with self.assertRaises(ValueError):connector.validate_context({**self.state,'thread':'not-a-uuid'})
  with self.assertRaises(ValueError):connector.validate_context({**self.state,'workspace':str(connector.ROOT.parent)})
 def test_credential_redirect_is_refused(self):
  self.assertIsNone(connector.NoRedirect().redirect_request(None,None,302,'',{},'https://other.test'))
 def test_reply_outbox_keeps_failed_upload_then_retries_without_credentials_in_file(self):
  with tempfile.TemporaryDirectory() as directory:
   folder=Path(directory);path=folder/(self.id+'.json');path.write_text(json.dumps({'id':self.id,'text':'Verified the requested update.'}),encoding='utf-8')
   def unavailable(*_):raise OSError('synthetic offline')
   with self.assertRaises(OSError):connector.flush_replies(self.state,folder,unavailable)
   self.assertTrue(path.exists());self.assertNotIn(self.state['token'],path.read_text())
   posted=[]
   connector.flush_replies(self.state,folder,lambda *args:posted.append(args))
   self.assertEqual(len(posted),1);self.assertFalse(path.exists())
 @unittest.skipUnless(connector.os.name=='nt','Windows user-bound DPAPI')
 def test_windows_credential_protection_round_trip(self):
  value=b'{"token":"synthetic-test-only"}';encrypted=connector.protect(value)
  self.assertNotEqual(encrypted,value);self.assertEqual(connector.protect(encrypted,decrypt=True),value)

if __name__=='__main__':unittest.main()
