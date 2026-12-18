module.exports=[94465,e=>e.a(async(t,a)=>{try{var L=e.i(79371),s=e.i(18899),T=e.i(18916),o=t([L]);[L]=o.then?(await o)():o;let O=null;function n(){return O||(O=(async()=>{await L.f.execute(s.B`
        CREATE TABLE IF NOT EXISTS providers (
          id text PRIMARY KEY,
          name text NOT NULL,
          slug text NOT NULL,
          base_url text NOT NULL,
          api_key text NOT NULL DEFAULT '',
          api_type text NOT NULL DEFAULT 'openai-chat',
          env_vars jsonb NOT NULL DEFAULT '[]'::jsonb,
          extra_config jsonb NOT NULL DEFAULT '{}'::jsonb,
          logo text,
          domain text,
          doc text,
          source text NOT NULL DEFAULT 'custom',
          group_name text NOT NULL DEFAULT 'My providers',
          enabled boolean NOT NULL DEFAULT true,
          is_default boolean NOT NULL DEFAULT false,
          status text NOT NULL DEFAULT 'unknown',
          status_message text,
          live_models jsonb NOT NULL DEFAULT '[]'::jsonb,
          model_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
          models_fetched_at timestamptz,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )`),await L.f.execute(s.B`
        CREATE TABLE IF NOT EXISTS conversations (
          id text PRIMARY KEY,
          title text NOT NULL DEFAULT 'محادثة جديدة',
          provider_id text NOT NULL,
          model text NOT NULL DEFAULT '',
          system_prompt text NOT NULL DEFAULT '',
          temperature real,
          thinking_level text NOT NULL DEFAULT 'medium',
          web_search boolean NOT NULL DEFAULT false,
          deep_research boolean NOT NULL DEFAULT false,
          terminal boolean NOT NULL DEFAULT false,
          code_mode boolean NOT NULL DEFAULT false,
          token_saver boolean NOT NULL DEFAULT true,
          pinned boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )`),await L.f.execute(s.B`
        CREATE TABLE IF NOT EXISTS messages (
          id text PRIMARY KEY,
          conversation_id text NOT NULL,
          role text NOT NULL,
          content text NOT NULL DEFAULT '',
          reasoning text NOT NULL DEFAULT '',
          model text NOT NULL DEFAULT '',
          provider_id text NOT NULL DEFAULT '',
          attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
          activities jsonb NOT NULL DEFAULT '[]'::jsonb,
          tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
          citations jsonb NOT NULL DEFAULT '[]'::jsonb,
          usage jsonb NOT NULL DEFAULT '{}'::jsonb,
          plan jsonb NOT NULL DEFAULT '[]'::jsonb,
          reactions jsonb NOT NULL DEFAULT '[]'::jsonb,
          truncated boolean NOT NULL DEFAULT false,
          error text,
          created_at timestamptz NOT NULL DEFAULT now()
        )`),await L.f.execute(s.B`
        CREATE TABLE IF NOT EXISTS settings (
          key text PRIMARY KEY,
          value jsonb NOT NULL DEFAULT '{}'::jsonb,
          updated_at timestamptz NOT NULL DEFAULT now()
        )`),await L.f.execute(s.B`
        CREATE TABLE IF NOT EXISTS catalog_cache (
          key text PRIMARY KEY,
          payload jsonb NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        )`),await L.f.execute(s.B`
        CREATE TABLE IF NOT EXISTS tool_runs (
          id text PRIMARY KEY,
          message_id text NOT NULL DEFAULT '',
          conversation_id text NOT NULL DEFAULT '',
          name text NOT NULL,
          args jsonb NOT NULL DEFAULT '{}'::jsonb,
          result jsonb NOT NULL DEFAULT '{}'::jsonb,
          error text,
          duration_ms integer NOT NULL DEFAULT 0,
          created_at timestamptz NOT NULL DEFAULT now()
        )`),await L.f.execute(s.B`ALTER TABLE providers ADD COLUMN IF NOT EXISTS extra_config jsonb NOT NULL DEFAULT '{}'::jsonb`),await L.f.execute(s.B`ALTER TABLE providers ADD COLUMN IF NOT EXISTS model_meta jsonb NOT NULL DEFAULT '{}'::jsonb`),await L.f.execute(s.B`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS deep_research boolean NOT NULL DEFAULT false`),await L.f.execute(s.B`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS code_mode boolean NOT NULL DEFAULT false`),await L.f.execute(s.B`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS token_saver boolean NOT NULL DEFAULT true`),await L.f.execute(s.B`ALTER TABLE messages ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb`),await L.f.execute(s.B`ALTER TABLE messages ADD COLUMN IF NOT EXISTS activities jsonb NOT NULL DEFAULT '[]'::jsonb`),await L.f.execute(s.B`ALTER TABLE messages ADD COLUMN IF NOT EXISTS plan jsonb NOT NULL DEFAULT '[]'::jsonb`),await L.f.execute(s.B`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '[]'::jsonb`),await L.f.execute(s.B`ALTER TABLE messages ADD COLUMN IF NOT EXISTS truncated boolean NOT NULL DEFAULT false`),await L.f.execute(s.B`CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id)`),await L.f.execute(s.B`CREATE INDEX IF NOT EXISTS conversations_updated_idx ON conversations (updated_at DESC)`)})().catch(e=>{throw O=null,e})),O}function N(e=""){let t="u">typeof crypto&&"randomUUID"in crypto?crypto.randomUUID():`${Date.now()}-${Math.random().toString(36).slice(2)}`;return e?`${e}_${t}`:t}function U(e){return{id:e.id,name:e.name,slug:e.slug,baseUrl:e.baseUrl,apiKey:e.apiKey,apiType:e.apiType,logo:e.logo,domain:e.domain,doc:e.doc,envVars:e.envVars??[],extraConfig:e.extraConfig??{},groupName:e.groupName,enabled:e.enabled,isDefault:e.isDefault,status:e.status,statusMessage:e.statusMessage,liveModels:e.liveModels??[],modelMeta:e.modelMeta??{}}}async function i(){return await n(),(await L.f.select().from(T.k).orderBy(s.B`${T.k.isDefault} desc, ${T.k.name} asc`)).map(U)}async function E(e){await n();let t=await L.f.select().from(T.k).where(s.B`${T.k.id} = ${e}`).limit(1);if(t.length)return U(t[0])}async function r(e="app"){await n();let t=await L.f.select().from(T.c).where(s.B`${T.c.key} = ${e}`).limit(1);return t[0]?.value??{}}async function A(e,t){await n(),await L.f.insert(T.c).values({key:e,value:t}).onConflictDoUpdate({target:T.c.key,set:{value:t,updatedAt:new Date}})}async function c(e){await n();try{await L.f.insert(T.Y).values({id:N("tool"),messageId:e.messageId,conversationId:e.conversationId,name:e.name,args:e.args,result:e.result,error:e.error??null,durationMs:e.durationMs})}catch{}}e.s(["T",0,n,"$",0,E,"e",0,r,"i",0,i,"p",0,c,"w",0,A,"f",0,N]),a()}catch(e){a(e)}},!1)];

//# sourceMappingURL=src_lib_store_ts_0w8--s20ec0w_._.js.map