# BH-SDP v2.8 — Snapshot & Delivery Protocol

## 🎯 Objetivo
Preservar o estado operacional entre sessões por meio de snapshots verificáveis e proporcionais ao risco. O snapshot é um contrato de continuidade, não um ritual obrigatório para cada resposta.

## 📋 Schema do Snapshot (`sdp_snapshot`)

```json
{
  "nome_do_projeto": "string",
  "versao_do_protocolo": "string",
  "tipo_de_arquitetura": "string",
  "meta_de_custo": "string",
  "fase_atual": "string",
  "nivel_de_risco": "BAIXO | MÉDIO | ALTO",
  "contagem_de_gates": "inteiro não negativo",
  "tentativas_equivalentes": "inteiro não negativo",
  "acoes_manuais": [
    "string"
  ],
  "ambiente": "localhost | Preview | Production",
  "destino_fisico": {
    "url": "string",
    "branch": "string",
    "sha_antes": "string",
    "sha_depois": "string"
  },
  "estado_green": {
    "codigo": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "backend": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "interface": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "operacao": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "implantacao": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "publicacao": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "experiencia_humana": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE"
  },
  "itens_deferred": [
    "string"
  ],
  "ancoras_fisicas": {
    "hash_do_commit": "string",
    "status_dos_testes": "PASSOU | FALHOU | NÃO_EXECUTADO",
    "ultimas_linhas_inspecionadas": "string"
  },
  "componentes_validados": [
    "string"
  ],
  "proximo_passo": "string"
}
```

## 🛡️ Regras de continuidade da contenção

1. O snapshot deve registrar o `profile_id`, o SHA-256 do manifesto confiável, a geração observada, a política WebSocket e o estado de qualificação por plataforma quando essas evidências existirem.
2. O registro de contenção no snapshot é apenas evidência de continuidade; ele nunca cria nem restaura autoridade.
3. `profile_id`, manifesto, geração, componentes e ambiente devem ser revalidados fisicamente pelo runtime confiável antes de reutilização.
4. Estado `NÃO_EXECUTADO` não pode ser promovido por inferência, por resultado de outro sistema operacional ou por CI genérico.
5. Mudança de perfil, manifesto, geração, componente, hash ou ambiente invalida reutilização da evidência de contenção.
6. Snapshot anterior não pode habilitar fallback, WebSocket, credencial, rede, mutação ou publicação que o perfil atual não qualifique explicitamente.

## ⚙️ BH-SDP v2.8 — Efeitos normativos de continuidade antifricção

As regras abaixo integram o próprio BH-SDP v2.8. O schema do sdp_snapshot acima permanece compatível com consumidores anteriores; não são exigidas novas chaves para snapshots existentes.

7. **Checkpoints materiais, não cerimoniais:** emitir snapshot em entrega final, troca relevante de sessão, risco, ambiente, escopo, autoridade ou responsável, bloqueio duradouro e fronteira de alto risco que exija recuperação. Não gerar snapshot a cada resposta, microtarefa ou gate já coberto.
8. **Continuidade verificável:** snapshots devem incluir referências físicas disponíveis e os estados já provados. Evidência de objeto, hash, perfil, geração e ambiente inalterados pode ser referenciada sem nova execução; alteração relevante exige revalidação.
9. **Um pacote de continuidade:** consolidar contexto, decisão, evidências e próximo passo em um único artefato proporcional; não repetir logs ou transportar manualmente credenciais entre etapas do mesmo runner autorizado.
10. **Sem promoção por inferência:** resultado NÃO_EXECUTADO nunca vira PASSOU por relato, memória, CI genérico ou snapshot; falhas em uma dimensão não eliminam a possibilidade de continuar atividades independentes autorizadas.
11. **Identidade remota:** quando houver operação remota, registrar URL, branch e SHA antes/depois, condicionados a CAS. Quando não houver remoto, usar NOT_APPLICABLE justificado sem fabricar SHA.
12. **Escopo e orçamento de fricção:** registrar excepcionalmente intervenções, gates e tentativas materiais, sem forçar novos checkpoints; ao exceder o orçamento justificar a interrupção. O snapshot não é fonte de autoridade.
13. **Contenção preservada:** as regras 1–6 de continuidade da contenção acima permanecem integrais e prevalecem quando houver conflito. Não há migração automática do perfil protegido v2.4 para v2.8.

## BH-SDP v2.8 — Continuidade terminal (normativa)

14. **Registro de conclusão:** para missões v2.8, acrescentar ao snapshot material o objeto `conclusao` abaixo ou referenciar um registro terminal versionado equivalente. Snapshots históricos não são reescritos; a ausência do registro em snapshot legado não prova fechamento. IDs e evidências devem ser verificáveis, sem hashes fabricados. A extensão não é ativação de runtime.

```json
{
  "conclusao": {
    "contrato_id": "string",
    "versao_entregavel": "string",
    "fronteira_terminal": "string",
    "criterios": [{"id": "string", "obrigatorio": true, "estado": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE", "evidencia": ["referência verificável"], "justificativa": "string"}],
    "orcamento": {"limite": "string", "consumo": "string"},
    "estado": "OPEN | BLOCKED | CLOSED_DELIVERED | CLOSED_QUALIFIED | CLOSED_ABORTED",
    "entrega_efetiva": ["referência verificável"],
    "backlog_deferred": ["string"],
    "motivo": "string",
    "proximo_passo": null
  }
}
```

15. **Sem continuação implícita:** em estado CLOSED_*, o próximo passo normativo é nulo; para compatibilidade com o schema anterior, o campo legado `proximo_passo` deve ser a string `NONE_CLOSED`. Em OPEN ou BLOCKED, registrar somente a próxima ação mínima coberta pela autoridade ou a decisão humana necessária; não gerar nova campanha automaticamente. O backlog não é uma fila de execução autorizada.
16. **Invariantes de fechamento:** CLOSED_DELIVERED e CLOSED_QUALIFIED exigem critérios obrigatórios PASSOU ou NOT_APPLICABLE justificado quando realmente inaplicáveis; DEFERRED, FALHOU e NÃO_EXECUTADO em critérios obrigatórios impedem fechamento bem-sucedido. CLOSED_DELIVERED exige prova da entrega contratada; CLOSED_QUALIFIED não comprova publicação, implantação nem prontidão comercial. CLOSED_ABORTED exige decisão humana e registro das lacunas. Nenhum estado terminal substitui evidência independente por dimensão.
17. **Retomada e preservação:** ao recuperar contexto, identificar primeiro o contrato e seu estado terminal. Preservar versões fechadas, evidências, identidade e limites. Não reabrir missão fechada por rotina, snapshot ou memória; referenciar nova autoridade e novo contrato ou revisão explícita autorizada. Não repetir validação inalterada apenas para criar outra incursão.
18. **Consolidação:** produzir um único relatório de encerramento verificável e proporcional com referência ao contrato, critérios, evidências, entrega, riscos e backlog. Não criar pacote adicional sem necessidade material. A extensão é subordinada às regras de contenção, autoridade e CAS anteriores; não ativa nem migra o runtime protegido.

**Regra de transição:** publicação normativa documental não prova ativação no runtime, nem modifica contratos ou arquivos históricos, credenciais, rede ou permissões.

## BH-SDP v2.8 — Adaptive Intelligence & Deterministic Execution

19. **Continuidade computacional.** Uma mudança de esforço é material quando altera a viabilidade de um critério, a capacidade disponível, o orçamento restante ou a forma de retomar o trabalho. No próximo registro pertinente, documente tarefa, motivo, recomendação, configuração observada quando disponível e impacto. Uma troca rotineira de nível não exige snapshot. Se já houver registro suficiente, referencie-o.
20. **Transferência entre agentes.** Ao transferir trabalho autorizado, forneça somente o objetivo e escopo vigentes, versão e identidade verificáveis, limites de autoridade, critérios pendentes, referências às evidências válidas, efeitos já realizados e próxima ação mínima com condição de parada. Omita credenciais, conteúdo protegido e dados pessoais desnecessários. O destinatário deve verificar procedência, acesso e validade antes de reutilizar resultados. A transferência não concede permissões. Se uma referência estiver inacessível, registre a lacuna e preserve as demais conclusões válidas.
21. **Consumo e retomada.** Antes de uma interrupção previsível por limite, preserve o último ponto confirmado e identifique operações em curso, resultados incertos e orçamento conhecido. Ao retomar, reconcilie identidade, autoridade, ambiente, perfil e efeitos pendentes antes de repetir uma ação. Retome no primeiro critério obrigatório sem evidência válida. Limite de sessão não invalida progresso nem renova o orçamento da missão. Se o orçamento contratual se esgotar, aplique BH-SEP 40. Uma missão encerrada segue as regras 15–17.

### Compatibilidade e exemplo

Mantenha os campos e estados anteriores. Quando necessário, use um registro complementar vinculado à missão, sem exigir novas chaves no snapshot nem reescrever snapshots históricos. Registre somente medições disponíveis, com unidade, origem e intervalo. A ausência de medição não equivale a consumo zero.

Exemplo de retomada após interrupção de uma consulta de estado. O registro aponta para a execução e o commit já verificados, indica que a conclusão está pendente e orienta consultar o resultado existente. Uma nova execução exige motivo documentado. Nenhum ajuste do runtime protegido decorre desse registro.

## BH-SDP v2.8 — Extensão de suficiência e recuperação (normativa)

22. **Compatibilidade condicionada.** Preservar o schema legado e usar registro complementar versionado quando necessário. Compatibilidade com consumidores reais permanece NÃO_EXECUTADO até teste específico; não migrar automaticamente. Distinguir versão normativa de versão estrutural.
23. **Evidência e ambiente.** No registro complementar, identificar origem, localização, objeto, identidade verificável, ambiente efetivo e condições de validade pertinentes. Representar ausência como NÃO_EXECUTADO e inaplicabilidade como NOT_APPLICABLE justificado; não fabricar valores físicos. Para LAB, VM, sandbox ou ambiente não representável no legado, registrar ambiente efetivo no complemento; não atribuir ambiente falso para satisfazer consumidor incompatível.
24. **Dimensões adicionais.** Registrar separadamente qualificação científica e prontidão editorial quando aplicáveis, com critérios, estados e evidências. Não promover resultados computacionais a essas dimensões. Preservar critérios obrigatórios e invariantes de fechamento.
25. **Reconciliação de efeitos.** Registrar operações interrompidas ou incertas, efeitos conhecidos, identidade anterior e observada, autoridade, recuperação autorizada e condição de parada. Bloquear repetição ou mutação dependente até reconciliação verificável; preservar ações independentes autorizadas.
26. **Registro complementar.** Usar estrutura identificada por versão própria, vinculada ao contrato e snapshot material. Campos pertinentes incluem ambiente efetivo, evidências, dimensões adicionais e recuperação. Campos desconhecidos podem ser nulos com estado e justificativa; não alterar tipos legados nem exigir complemento de snapshots históricos. O registro não cria autoridade nem ativa runtime.
