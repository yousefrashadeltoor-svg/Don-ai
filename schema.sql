--
-- PostgreSQL database dump
--

\restrict 81nxDomCGDjLztg8zumeJnh7iGyrmj5afClPOsnfHTesIV7GkXdMrTinLoDQ0tB

-- Dumped from database version 15.19 (Debian 15.19-0+deb12u1)
-- Dumped by pg_dump version 15.19 (Debian 15.19-0+deb12u1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: catalog_cache; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.catalog_cache (
    key text NOT NULL,
    payload jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conversations (
    id text NOT NULL,
    title text DEFAULT 'New chat'::text NOT NULL,
    provider_id text NOT NULL,
    model text DEFAULT ''::text NOT NULL,
    system_prompt text DEFAULT ''::text NOT NULL,
    temperature real,
    thinking_level text DEFAULT 'medium'::text NOT NULL,
    web_search boolean DEFAULT false NOT NULL,
    terminal boolean DEFAULT false NOT NULL,
    pinned boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deep_research boolean DEFAULT false NOT NULL,
    code_mode boolean DEFAULT false NOT NULL,
    token_saver boolean DEFAULT true NOT NULL
);


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id text NOT NULL,
    conversation_id text NOT NULL,
    role text NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    reasoning text DEFAULT ''::text NOT NULL,
    model text DEFAULT ''::text NOT NULL,
    provider_id text DEFAULT ''::text NOT NULL,
    tool_calls jsonb DEFAULT '[]'::jsonb NOT NULL,
    citations jsonb DEFAULT '[]'::jsonb NOT NULL,
    usage jsonb DEFAULT '{}'::jsonb NOT NULL,
    error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    attachments jsonb DEFAULT '[]'::jsonb NOT NULL,
    activities jsonb DEFAULT '[]'::jsonb NOT NULL,
    plan jsonb DEFAULT '[]'::jsonb NOT NULL,
    reactions jsonb DEFAULT '[]'::jsonb NOT NULL,
    truncated boolean DEFAULT false NOT NULL
);


--
-- Name: providers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.providers (
    id text NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    base_url text NOT NULL,
    api_key text DEFAULT ''::text NOT NULL,
    api_type text DEFAULT 'openai-chat'::text NOT NULL,
    env_vars jsonb DEFAULT '[]'::jsonb NOT NULL,
    logo text,
    domain text,
    doc text,
    source text DEFAULT 'custom'::text NOT NULL,
    group_name text DEFAULT 'My providers'::text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    status text DEFAULT 'unknown'::text NOT NULL,
    status_message text,
    live_models jsonb DEFAULT '[]'::jsonb NOT NULL,
    models_fetched_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    extra_config jsonb DEFAULT '{}'::jsonb NOT NULL,
    model_meta jsonb DEFAULT '{}'::jsonb NOT NULL
);


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    key text NOT NULL,
    value jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tool_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tool_runs (
    id text NOT NULL,
    message_id text DEFAULT ''::text NOT NULL,
    conversation_id text DEFAULT ''::text NOT NULL,
    name text NOT NULL,
    args jsonb DEFAULT '{}'::jsonb NOT NULL,
    result jsonb DEFAULT '{}'::jsonb NOT NULL,
    error text,
    duration_ms integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: catalog_cache catalog_cache_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.catalog_cache
    ADD CONSTRAINT catalog_cache_pkey PRIMARY KEY (key);


--
-- Name: conversations conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_pkey PRIMARY KEY (id);


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);


--
-- Name: providers providers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.providers
    ADD CONSTRAINT providers_pkey PRIMARY KEY (id);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (key);


--
-- Name: tool_runs tool_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tool_runs
    ADD CONSTRAINT tool_runs_pkey PRIMARY KEY (id);


--
-- Name: conversations_updated_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversations_updated_idx ON public.conversations USING btree (updated_at DESC);


--
-- Name: messages_conversation_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX messages_conversation_idx ON public.messages USING btree (conversation_id);


--
-- PostgreSQL database dump complete
--

\unrestrict 81nxDomCGDjLztg8zumeJnh7iGyrmj5afClPOsnfHTesIV7GkXdMrTinLoDQ0tB

