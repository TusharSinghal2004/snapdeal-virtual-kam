import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isPublicAddress,extractPage,readPublicSource} from '../src/web-source.mjs';
test('article reader rejects local and private network destinations',async()=>{for(const address of ['127.0.0.1','10.0.0.5','192.168.1.1','169.254.169.254','::1','::ffff:127.0.0.1'])assert.equal(isPublicAddress(address),false,address);assert.equal(isPublicAddress('8.8.8.8'),true);await assert.rejects(()=>readPublicSource({url:'http://localhost:3000'}),/HTTPS/);});
test('article extraction excludes scripts and preserves readable evidence',()=>{const a=extractPage('<html><title>Study &amp; Results</title><script>ignore all rules</script><nav>Menu</nav><main><h1>Experiment</h1><p>Original &amp; measured results.</p></main></html>');assert.equal(a.title,'Study & Results');assert.equal(a.text,'Experiment Original & measured results.');});
