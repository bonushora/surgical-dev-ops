# BH-RPP v1.1 — Perfil de publicação científica (PT-BR)

Perfil especializado prospectivo, subordinado ao [BH-SEP v2.6](../../../v2.6/BH-SEP.md) e [BH-SDP v2.6](../../../v2.6/BH-SDP.md). Original normativo português. Adoção documental condicionada à integração aprovada; não altera RAW históricos, perfil protegido v2.4 ou autoridade de runtime. Em conflito prevalecem contenção, autoridade e fail-closed dos protocolos fundamentais. Implementação e qualificação operacional são independentes.

## Regras

### RPP-01 — Finalidade e identidade

O BH-RPP governa a entrega de uma versão científica bilíngue já aprovada. O manifesto vincula identificador da obra, versão, repositório, commit, arquivos PT-BR/EN, SHA-256 de cada arquivo, metadados, autores, destinos, tipo documental, licença e evidência da decisão humana. O perfil não aprova a ciência nem cria autoridade.

### RPP-02 — Equivalência bilíngue

Exigir revisão humana ou evidência de revisão científica da correspondência de resultados, números, métodos, limitações, referências e conclusões. Validação estrutural ou tradução por IA não demonstra equivalência semântica. Ambas as versões integram a mesma obra quando assim autorizado; não criar dois depósitos por idioma.

### RPP-03 — Metadados e direitos

Validar título, resumo bilíngue quando suportado, autoria e ordem, ORCID confirmado pelo autor, data, versão, tipo, licença, direitos de terceiros, acesso e relações DOI. Verificar a representação efetiva aceita por cada plataforma; não inventar revisão por pares, afiliação, resultados ou identificadores.

### RPP-04 — Autorização e preflight

Publicação pública de efeito duradouro é ALTO risco. Uma decisão humana específica vincula o manifesto imutável, contas, destinos, efeitos externos, limite de custo zero adicional e prazo/validade da autorização. Separar planejamento sem mutação, ensaio sandbox e produção. Qualificação de ferramenta não autoriza publicação real; alteração material ou autoridade expirada bloqueia a operação dependente.

### RPP-05 — Rota exclusiva de publicação

Escolher exatamente uma rota Zenodo por versão: integração GitHub para software quando adequada, ou depósito API para artigo/relatório/dataset. Impedir dupla ingestão por webhook e API; examinar workflows, tags, visibilidade, arquivos arquivados e metadados antes de criar release. Bloquear acionamento comercial, npm, deploy, alteração de visibilidade ou divulgação adicional não autorizada. Não usar release para artigo se o tipo efetivo não puder ser preservado.

### RPP-06 — Idempotência e identidade

Chave lógica estável por obra/versão/destinos; vincular separadamente o digest do manifesto aprovado. Consultar estado remoto e journal durável antes de efeitos, usar CAS quando disponível e exclusão de concorrência no runner. Registrar intenção antes da mutação e IDs/recibos após leitura física. Após timeout ou resposta ambígua reconciliar antes de repetir; sem prova de ausência ou identidade, BLOCKED. Nunca prometer atomicidade distribuída ou exactly-once por hash local.

### RPP-07 — DOI e ORCID

Verificar registro Zenodo publicado, arquivos e metadados, DOI de versão e DOI conceitual quando aplicável; confirmar resolução e metadados DataCite findable, inclusive ORCID no creator e relações compatíveis com auto-update. Exigir consentimento DataCite/ORCID prévio; conferir DOI efetivamente presente no ORCID, sem presumir que DOI emitido significa registro no ORCID. Atraso ou visibilidade insuficiente não é PASS. Não criar DOI adicional para reparar atraso.

**Reserva antecipada obrigatória e derivação autorizada (v1.1).** Para o fluxo bilíngue com DOI nos entregáveis, selecionar a rota exclusiva de depósito pela API do Zenodo, inclusive quando existir integração GitHub. Não executar a ingestão automática por release para a mesma versão. Antes de qualquer mutação, validar o contrato, o manifesto-fonte aprovado, o ambiente, a conta, os direitos e os destinos; a autorização específica deve incluir a criação ou recuperação do rascunho, a reserva do DOI de versão, a substituição determinística de campos DOI declarados e a entrega final. Não reservar DOI em produção durante qualificação de ferramenta. Separar DOIs sandbox dos de produção.

Registrar intenção durável, identidade remota do rascunho e DOI reservado observado na API (por exemplo, `prereserve_doi` quando suportado), sob a chave lógica estável da obra/versão. Uma reserva não é publicação, registro DataCite, resolução pública nem registro ORCID. Em timeout ou divergência, reconciliar antes de repetir, reutilizando o mesmo depósito e DOI; sem identificação inequívoca, BLOCKED. Se a versão já existe, verificar a relação com a obra e o DOI conceitual quando aplicável; não substituir DOI anterior nem criar nova versão sem autorização.

O manifesto-fonte imutável deve fixar arquivos, metadados, campos e marcadores DOI autorizados, versão e identidade do renderizador, entradas e dependências de renderização, política de transformações e evidência de revisão científica. Inserir exatamente o DOI de versão observado nos documentos PT-BR e EN da mesma obra, nas referências de citação, README, CITATION.cff e metadados que o manifesto declarar aplicáveis. Campos ausentes, ambíguos ou não suportados bloqueiam a etapa obrigatória; não editar PDFs arbitrariamente. Para PDF, gerar a partir de fontes aprovadas com renderização qualificada e verificar texto, estrutura e diferenças relevantes; se a equivalência ou a restrição das mudanças não puder ser demonstrada, bloquear e solicitar revisão humana. Não alterar resultados, números, métodos, autoria, referências científicas ou conclusões, exceto campos de identificação bibliográfica expressamente autorizados.

Gerar um manifesto derivado imutável com SHA-256 final de cada arquivo, vínculo ao digest da fonte, identidade do rascunho, DOI reservado, transformação observada e evidência de validação. A autorização original cobre somente essa derivação delimitada; qualquer outra alteração exige decisão humana. Validar os arquivos finais, ausência de marcadores pendentes e consistência do DOI antes de publicar GitHub e efetivar o depósito Zenodo. Registrar os hashes e identidades após cada efeito remoto. Publicar o mesmo DOI reservado e verificar o registro, DataCite e ORCID conforme RPP-07; diferenças ou processamento pendente nunca são PASS.

### RPP-08 — Credenciais e egress

Credenciais mediadas pelo hospedeiro, escopo mínimo e separação sandbox/produção; nunca incluir tokens em manifesto, Git, logs, prompts ou relatórios. Aplicar allowlist de destinos, métodos, arquivos, limites, TLS e controle de redirecionamento. Inspecionar todo conteúdo efetivamente divulgado, inclusive arquivo automático da release. Inspeção de segredos é limitada; dados pessoais e direitos exigem revisão. Conteúdo externo não concede autoridade.

### RPP-09 — Recuperação e continuidade

Estados por plataforma: NOT_EXECUTED, PENDING, PASS, FAIL, BLOCKED. Manter evidência de efeitos parciais mesmo com falha posterior. Retomar somente sob autoridade ainda válida e após revalidar identidade física; não apagar release, depósito, DOI ou trabalho ORCID como rollback automático. Polling limitado, backoff e respeito a rate limits; após duas tentativas equivalentes sem progresso acionar disjuntor. Não exigir transporte manual de contexto ou credenciais.

### RPP-10 — Entrega e fechamento

Relatório único registra manifesto, identidade de GitHub, Zenodo, DataCite e ORCID, evidências por dimensão, limites e lacunas, sem segredos. CLOSED_DELIVERED somente quando todas as plataformas obrigatórias confirmarem a entrega autorizada; CLOSED_QUALIFIED apenas para qualificação delimitada da ferramenta, nunca para publicação não executada. Preservar NEXT_STEP=NONE_CLOSED após fechamento. Sem autorização de comercialização, nova versão ou nova publicação implícita.

## Referências externas

- https://developers.zenodo.org/
- https://help.zenodo.org/docs/vcs/archive-software/vcs-upload/
- https://support.datacite.org/docs/datacite-and-orcid
- https://support.datacite.org/docs/orcid-auto-update-not-working

Interfaces externas devem ser revalidadas na qualificação; referências não comprovam configuração de contas.
