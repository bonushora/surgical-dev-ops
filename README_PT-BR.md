# Surgical DevOps

[![Accelerator Conformance](https://github.com/bonushora/surgical-dev-ops/actions/workflows/accelerator-conformance.yml/badge.svg)](https://github.com/bonushora/surgical-dev-ops/actions/workflows/accelerator-conformance.yml)
[![Licença: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

> Uma fronteira operacional determinística para agentes probabilísticos de engenharia com IA.

English: [README.md](./README.md)

O Surgical DevOps é um orquestrador de desenvolvimento open source que mantém os
modelos de IA fora da fronteira de confiança operacional. Os modelos podem
raciocinar, explicar e propor. Autoridade humana, escopo, execução, evidência,
mutação e tratamento de falhas permanecem governados por contratos determinísticos.

O projeto **não** afirma tornar determinístico um modelo de linguagem. Ele torna o
sistema operacional ao redor do modelo explícito, limitado, auditável e fail-closed.

## Baseline qualificado atual

| Evidência | Valor |
| --- | --- |
| Linha de release | Surgical DevOps v2.6.0-rc.6 |
| Commit do baseline fisicamente verificado mais recente | `24f0f1946eb795b3464b2846953e191755b9c8c3` |
| Qualificação exact-ref histórica | Accelerator Conformance `34860826996`; Ubuntu, macOS e Windows: **PASS** |
| Qualificação histórica por push em main | Accelerator Conformance `34862373028`; mesmo SHA e matriz nativa: **PASS** |
| Limitação histórica dos artefatos | Zero artefatos retidos; os totais canônicos não foram retidos de forma legível por máquina |
| Política atual de binding da revisão | `RUNTIME_EXACT_SHA_EVIDENCE`; a tupla final SHA/run/artefatos é produzida externamente pelo CI |
| Revisão externa de engenharia | **NÃO CONCLUÍDA**; release não está autorizado |
| Protocolos normativos ativos | BH-SEP v2.4 + BH-SDP v2.4; contenção integrada ao RAW |

A trilha completa, incluindo os runs que falharam antes do baseline verde, está em
[Evidências de Engenharia](./docs/ENGINEERING_EVIDENCE.md).
Revisores independentes podem começar pelo
[Pacote de Revisão Externa](./docs/EXTERNAL_ENGINEERING_REVIEW.md).

## Por que este projeto existe

Ferramentas de engenharia com IA são probabilísticas, mas escrita em filesystem,
execução de processos, estado Git, credenciais e mutação de produção exigem
autoridade determinística:

```text
Objetivo humano
      |
      v
Cognição probabilística (sem autoridade operacional)
      |
      v
Contratos determinísticos de admissão e autoridade
      |
      v
Orchestrator canônico
      |
      v
Adapter governado -> evidência vinculada ou resultado fail-closed
```

O provider de IA nunca se torna provider de autoridade. Uma resposta útil, um
plano ou uma saída confiante do modelo não autorizam uma operação física.

## Invariantes centrais

- **Soberania humana:** autoridade crítica nasce de intenção humana verificada.
- **Intenção não é autoridade:** linguagem natural não cria capabilities.
- **Inspecionar primeiro:** mutação exige inspeção declarativa e escopo limitado.
- **PATCH por padrão:** alterações mínimas prevalecem sobre reescritas amplas.
- **Grants exatos:** operações vinculam ação, alvo, workspace, lifecycle, risco e identidade.
- **Sem execução direta do modelo:** providers cognitivos não recebem autoridade
  de filesystem, shell, processo, rede, credenciais ou mutação.
- **Estado de mutação durável:** locking, journal, autoridade de commit, recovery e
  replay permanecem explícitos.
- **Fail-closed:** evidência ausente, inválida, expirada, ambígua ou não qualificada
  não pode se tornar sucesso.

## Qualificação por plataforma

| Plataforma | Mecanismo qualificado | Estado da evidência |
| --- | --- | --- |
| Linux | Contenção Bubblewrap deny-default e primitivas POSIX | Baseline exact-ref histórico: PASS; artefato EER-1 final aguarda CI autorizado |
| macOS | Perfil Seatbelt deny-default aplicado por helper nativo fixo | Baseline exact-ref histórico: PASS; artefato EER-1 final aguarda CI autorizado |
| Windows | Helper fixo de segurança/durabilidade Win32 e adapters governados | Baseline exact-ref histórico: PASS; artefato EER-1 final aguarda CI autorizado |

Esses mecanismos não são apresentados como sandboxes idênticos. São implementações
nativas diferentes avaliadas contra contratos limitados em comum. Consulte
[Evidências de Engenharia](./docs/ENGINEERING_EVIDENCE.md).

## IA governada e modos de interação

- **NATURAL:** linguagem orientada a resultados e revelação progressiva.
- **ENGINEER:** linguagem natural com evidências técnicas relevantes.
- **EXPERT:** controle determinístico orientado a comandos.

NATURAL pode descobrir e ativar automaticamente somente um modelo Ollama local
qualificado, já instalado e atrás do transporte canônico de loopback; nenhum
modelo é baixado. Providers externos são somente opt-in explícito, e uma seleção
humana explícita nunca é substituída silenciosamente. Nenhuma seleção concede
autoridade operacional. Providers são substituíveis e permanecem fora da
autoridade operacional. Análises amplas no modo
NATURAL atravessam autorização humana, vinculam uma sessão física determinística
do workspace, abrem um índice de descoberta governado, aplicam inspeção de
conteúdo sensível antes de exposição ao provider, avaliam microleituras contra um
envelope de tarefa limitado e registram auditoria sem conteúdo.

Para engenharia avançada de repositório, OpenAI Codex é o agente de referência
recomendado e o alvo mais próximo do ciclo conversacional completo de
desenvolvimento. Essa recomendação não concede autoridade privilegiada nem
alega superioridade comparativa universal. Consulte o
[guia bilíngue de seleção de agentes de IA](./docs/AI_PROVIDER_SELECTION_PT-BR.md).

O modo ENGINEER acrescenta uma proposta imutável vinculada ao alvo READ_FILE e
ao SHA-256 BEFORE realmente observados. O fluxo para obrigatoriamente em
`HUMAN_AUTHORITY_REQUIRED`; a mutação física continua sendo uma operação R3
explícita e separada.

## Início rápido

Runtime declarado: Node.js `>=24.18.0`.

```bash
npm install -g surgical-dev-ops
surgical-devops --version
surgical-devops --help
surgical-devops
```

Para executar a integração governada com o Codex SDK usando o mesmo comando no
Linux, macOS e Windows:

```bash
npm run start:codex
```

Esse caminho usa a autenticação local do Codex já configurada na máquina. O
Codex permanece somente cognitivo e `read-only`; mutações físicas continuam
passando pelos adapters governados do Surgical DevOps.

O executável de compatibilidade `surgical` também é fornecido. Para executar a suíte:

Na primeira execução em um terminal humano, um onboarding bilíngue seleciona uma
das três experiências fornecidas pela mesma instalação: `NATURAL`, `ENGINEER` ou
`EXPERT`. Para refazer a preferência de interface:

```bash
surgical-devops --configure
```

Para usar um perfil somente na invocação atual, sem alterar a preferência salva:

```bash
surgical-devops --interaction NATURAL
surgical-devops --interaction ENGINEER
surgical-devops --interaction EXPERT
```

Para selecionar o idioma completo das superfícies humanas somente na invocação
atual, sem reescrever a preferência salva:

```bash
surgical-devops --language pt-BR
surgical-devops --language en
```

A preferência não contém autoridade operacional. Todos os perfis usam o mesmo
Orchestrator e os mesmos contratos BH-SEP/BH-SDP, R3, journal, Manifest CAS e
anti-replay.

Para executar a suíte:

```bash
npm ci
npm test
```

## Protocolos normativos e RAW imutáveis

As versões dos protocolos são independentes da release do software Surgical
DevOps: `v2.6.0-rc.6` identifica o software. O perfil normativo ativo documentado
é BH-SEP/BH-SDP v2.4 com contenção integrada. Atualizar a documentação não
qualifica nem migra automaticamente um runtime implantado.

A v2.8 orienta novas missões autorizadas. O perfil protegido ativo permanece v2.4.

### v2.2 — Histórica — preservada

- [BH-SEP v2.2 — RAW original](https://raw.githubusercontent.com/bonushora/surgical-dev-ops/main/protocols/BH-SEP.md)
- [BH-SDP v2.2 — RAW original](https://raw.githubusercontent.com/bonushora/surgical-dev-ops/main/protocols/BH-SDP.md)
- [BH-SEP v2.2 — original normativo PT-BR](./protocols/BH-SEP.md)
- [BH-SDP v2.2 — original normativo PT-BR](./protocols/BH-SDP.md)
- [BH-SEP v2.2 — tradução EN](./protocols/BH-SEP_EN.md)
- [BH-SDP v2.2 — tradução EN](./protocols/BH-SDP_EN.md)

### v2.3 — Histórica — preservada

- [BH-SEP v2.3 — original normativo PT-BR](./protocols/v2.3/BH-SEP.md)
- [BH-SDP v2.3 — original normativo PT-BR](./protocols/v2.3/BH-SDP.md)
- [BH-SEP v2.3 — tradução EN](./protocols/v2.3/BH-SEP_EN.md)
- [BH-SDP v2.3 — tradução EN](./protocols/v2.3/BH-SDP_EN.md)

#### Cópias combinadas derivadas

- [BH-SEP + BH-SDP v2.3 — cópia combinada PT-BR](./protocols/v2.3/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.3 — cópia combinada EN](./protocols/v2.3/BH-PROTOCOLS_EN.md)

#### Perfil operacional BH-CONTAINMENT v2.3 — histórico

- [Ponto de entrada operacional — PT-BR](./protocols/v2.3/BH-CONTAINMENT-PROFILE.md)
- [Operational entry point — English](./protocols/v2.3/BH-CONTAINMENT-PROFILE_EN.md)
- [Extensão BH-CONTAINMENT — PT-BR](./protocols/v2.3/BH-CONTAINMENT.md)
- [BH-CONTAINMENT extension — English](./protocols/v2.3/BH-CONTAINMENT_EN.md)

O perfil protegido histórico v2.3 é BH-SEP v2.3 + BH-SDP v2.3 +
BH-CONTAINMENT. Ele permanece preservado como evidência histórica imutável e
não pode servir como fallback menos restritivo para o perfil contido ativo
v2.4.

### v2.4 — Runtime protegido ativo — contenção integrada

- [BH-SEP v2.4 — original normativo PT-BR](./protocols/v2.4/BH-SEP.md)
- [BH-SDP v2.4 — original normativo PT-BR](./protocols/v2.4/BH-SDP.md)
- [BH-SEP/BH-SDP v2.4 — adendo antifricção ratificado (PT-BR)](./protocols/v2.4/BH-ANTI-FRICTION-ADDENDUM.md)
- [BH-SEP v2.4 — tradução EN](./protocols/v2.4/BH-SEP_EN.md)
- [BH-SDP v2.4 — tradução EN](./protocols/v2.4/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.4 — cópia combinada PT-BR](./protocols/v2.4/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.4 — cópia combinada EN](./protocols/v2.4/BH-PROTOCOLS_EN.md)
- [Perfil de contenção integrada — PT-BR](./protocols/v2.4/BH-CONTAINMENT-PROFILE.md)
- [Perfil de contenção integrada — English](./protocols/v2.4/BH-CONTAINMENT-PROFILE_EN.md)

O perfil protegido ativo é BH-SEP v2.4 + BH-SDP v2.4, com contenção incorporada diretamente aos RAW normativos. A v2.3 permanece como evidência histórica imutável.

### v2.5 — Versão documental anterior — antifricção integrada

- [BH-SEP v2.5 — original normativo PT-BR](./protocols/v2.5/BH-SEP.md)
- [BH-SDP v2.5 — original normativo PT-BR](./protocols/v2.5/BH-SDP.md)
- [BH-SEP v2.5 — tradução EN](./protocols/v2.5/BH-SEP_EN.md)
- [BH-SDP v2.5 — tradução EN](./protocols/v2.5/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.5 — cópia combinada PT-BR](./protocols/v2.5/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.5 — cópia combinada EN](./protocols/v2.5/BH-PROTOCOLS_EN.md)

A v2.5 integra as regras antifricção aos próprios protocolos para novas missões autorizadas. Isso **não** migra nem qualifica automaticamente o runtime. O loader de contenção confiável permanece pinado na v2.4 até nova qualificação específica.

### v2.6 — Conclusão e entrega

- [BH-SEP v2.6 — original normativo PT-BR](./protocols/v2.6/BH-SEP.md)
- [BH-SDP v2.6 — original normativo PT-BR](./protocols/v2.6/BH-SDP.md)
- [BH-SEP v2.6 — tradução EN](./protocols/v2.6/BH-SEP_EN.md)
- [BH-SDP v2.6 — tradução EN](./protocols/v2.6/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.6 — cópia combinada PT-BR](./protocols/v2.6/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.6 — cópia combinada EN](./protocols/v2.6/BH-PROTOCOLS_EN.md)

A v2.6 incorpora fronteira terminal, congelamento de escopo, admissão de incursões, encerramento obrigatório e continuidade terminal aos protocolos. Aplicação documental prospectiva a missões autorizadas; o perfil protegido v2.4 permanece inalterado. Não é ativação de runtime.

### v2.7 — Adaptive Intelligence & Deterministic Execution

- [BH-SEP v2.7 — original normativo PT-BR](./protocols/v2.7/BH-SEP.md)
- [BH-SDP v2.7 — original normativo PT-BR](./protocols/v2.7/BH-SDP.md)
- [BH-SEP v2.7 — tradução EN](./protocols/v2.7/BH-SEP_EN.md)
- [BH-SDP v2.7 — tradução EN](./protocols/v2.7/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.7 — cópia combinada PT-BR](./protocols/v2.7/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.7 — cópia combinada EN](./protocols/v2.7/BH-PROTOCOLS_EN.md)

BH-SEP 44–48 e BH-SDP 19–21 disciplinam esforço por tarefa, transferência e retomada. O rigor da validação permanece obrigatório.

### v2.8 — Suficiência, recuperação e utilidade

- [BH-SEP v2.8 — original normativo PT-BR](./protocols/v2.8/BH-SEP.md)
- [BH-SDP v2.8 — original normativo PT-BR](./protocols/v2.8/BH-SDP.md)
- [BH-SEP v2.8 — tradução EN](./protocols/v2.8/BH-SEP_EN.md)
- [BH-SDP v2.8 — tradução EN](./protocols/v2.8/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.8 — cópia combinada PT-BR](./protocols/v2.8/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.8 — cópia combinada EN](./protocols/v2.8/BH-PROTOCOLS_EN.md)

Ratificação documental em 22/12/2026. A redação original da proposta é preservada; este registro documenta sua ratificação. A preservação estrutural do schema não comprova compatibilidade operacional com consumidores reais, conforme BH-SDP 22. BH-SEP 49–54 e BH-SDP 22–26 disciplinam suficiência, qualificação científica, recuperação, utilidade e validade das evidências. O perfil protegido v2.4 permanece inalterado. Não é ativação de runtime.

**Limites da qualificação v2.8.** O português é a fonte normativa. A tradução inglesa recebeu revisão pelo autor, mas não revisão independente. A publicação documental com essa ressalva foi autorizada pelo responsável humano em 22/12/2026. A regressão registrou 1.730 aprovações, sete falhas e nove testes ignorados. As sete falhas foram reproduzidas na baseline v2.7; nenhuma nova falha foi identificada na comparação. A qualificação operacional integral permanece não demonstrada. GLOBAL_GREEN=false.

Versões futuras devem usar novos caminhos versionados e não podem sobrescrever ou
redirecionar os RAW originais. Consulte [Preservação dos Protocolos](./protocols/README.md)
e a [ADR-018](./docs/adr/ADR-018-immutable-protocol-raw-and-international-documentation.md).

## Arquitetura e evidências

- [Trilha de Evidências de Engenharia](./docs/ENGINEERING_EVIDENCE.md)
- [Mapa da Documentação](./docs/DOCUMENTATION.md)
- [Trust Boundary — ADR-004](./docs/adr/ADR-004-surgical-devops-orchestrator-trust-boundary.md)
- [Autoridade Humana — ADR-006](./docs/adr/ADR-006-authenticated-human-authority-boundary.md)
- [Journal e Recovery — ADR-007](./docs/adr/ADR-007-governed-mutation-transaction-recovery.md)
- [Adapter Windows — ADR-008](./docs/adr/ADR-008-windows-native-filesystem-safety-durability.md)
- [Autoridade Content-Addressed — ADR-010](./docs/adr/ADR-010-governed-content-addressed-workspace-authority.md)
- [Modos de Interação — ADR-011](./docs/adr/ADR-011-intent-driven-orchestration-user-modes.md)
- [Comportamento Governado da IA — ADR-014](./docs/adr/ADR-014-governed-ai-behavior-contract.md)
- [Experiência Humana Bilíngue Completa — ADR-031](./docs/adr/ADR-031-complete-bilingual-human-experience_PT-BR.md)
- [Experiência Governada Determinística de Workspace — ADR-034](./docs/adr/ADR-034-deterministic-governed-workspace-experience.md)
- [Experiência NATURAL Agentic Governada — ADR-036](./docs/adr/ADR-036-natural-agentic-governed-experience.md)
- [Gateway Governado Integrado de Agente — ADR-037](./docs/adr/ADR-037-integrated-governed-agent-gateway-and-conversational-control-surface.md)

## O que o CI verde não afirma

- Não é prova de segurança absoluta.
- Não torna determinístico o raciocínio probabilístico do modelo.
- Não afirma durabilidade universal contra perda física de energia.
- `POWER_LOSS_VALIDATED` permanece falso até qualificação física específica.
- O CAS estrito de pathname permanece não qualificado conforme a ADR-009.
- Windows, Linux e macOS não possuem primitivas de isolamento idênticas.
- Revisão adversarial externa permanece uma qualificação separada.
- O desafio externo reproduzível está disponível em
  [`docs/review/TRY_TO_BREAK_IT.md`](docs/review/TRY_TO_BREAK_IT.md).

Afirmações sem suporte permanecem não qualificadas em vez de se tornarem verdes.

## Contribuindo e licença

Leia [CONTRIBUTING.md](./CONTRIBUTING.md). Alterações devem preservar o modelo de
autoridade, a paridade bilíngue, os RAW estáveis e o comportamento fail-closed.

[MIT](./LICENSE) © 2026 Thales Rangel.
