---
name: _local-edr-policy-058-regras-de-arquivos-e-sincronizacao-mac-icloud
description: Define onde o código deste projeto vive de verdade (GitHub), como o clone no Mac do usuário se relaciona com a cópia espelhada no iCloud Drive, e o que fazer ao terminar qualquer tarefa (commit, push, aviso de git pull). Use sempre que uma sessão (nuvem ou Mac) terminar uma tarefa, decidir onde editar um arquivo, ou precisar identificar qual repositório é o app e qual é o site.
apply-to: todo o repositório — convenção de workflow de arquivos, não um componente de código específico
valid-from: 2026-12-18
---

# _local-edr-policy-058: Regras de Arquivos e Sincronização Mac/iCloud

## Context and Problem Statement

O usuário trabalha com múltiplos repositórios (pelo menos um app SwiftUI e pelo menos um site/web,
como este) em duas superfícies diferentes — sessões na nuvem (sem acesso ao Mac do usuário) e
sessões rodando no próprio Mac dele. O Mac também mantém uma cópia espelhada do código no iCloud
Drive, atualizada por um gancho de git local, não por edição direta.

Sem uma regra explícita, há risco real de: editar a cópia do iCloud (que é sobrescrita
silenciosamente no próximo commit/pull, perdendo a edição), deixar trabalho feito fora do clone
git (ex. em Downloads/Desktop) sem nunca chegar ao GitHub, ou uma sessão de nuvem reportar sucesso
sem deixar claro que o Mac do usuário ainda precisa de um passo manual (`git pull`) pra se atualizar.

## Decision Outcome

**O repositório git no GitHub (`talessc74`) é a fonte oficial do código. Toda tarefa termina em
commit + push. A cópia do iCloud é só espelho automático, nunca editada à mão. Nada é apagado sem
deixar rastro.**

### Details

**1. GitHub como fonte oficial**
Nenhum trabalho fica só em pasta solta — toda tarefa, em qualquer superfície, termina com o
código commitado e enviado ao repositório correspondente em `talessc74` no GitHub.

**2. No Mac, o clone git é a pasta de trabalho**
Edição e commit acontecem dentro do clone git local. A cópia do iCloud nunca é editada
diretamente — qualquer edição feita lá é perdida no próximo commit/pull, que sobrescreve o
espelho.

**3. Cópia do iCloud é só espelho automático**
Caminho: `iCloud Drive > Empresa Rádio Kactus > Projetos > <nome do app> > Código`. Atualizada
sozinha por um gancho de git no Mac, disparado a cada commit ou `git pull` — nunca editada à mão
por uma sessão (de nuvem ou local) nem pelo usuário.

**4. Sessão de nuvem não alcança o iCloud do usuário**
Uma sessão rodando na nuvem (como esta) não tem acesso ao Mac nem ao iCloud do usuário. Ao
terminar uma tarefa nessa condição: fazer commit e push normalmente, e **avisar explicitamente
o usuário pra rodar `git pull` no clone do Mac** — só esse passo (feito pelo usuário, não pela
sessão) atualiza o espelho do iCloud via gancho local.

**5. Trabalho fora do clone precisa ser trazido pra dentro**
Se uma sessão rodando no Mac do usuário produzir mudanças fora do clone git (ex. Swift
Playgrounds, Downloads, Desktop), essas mudanças precisam ser levadas pra dentro do clone,
commitadas e enviadas — não ficam onde foram geradas.

**6. Nunca apagar — mover pra `_arquivo`**
Remoção de arquivo não é exclusão: o que sai de circulação vai para uma pasta `_arquivo` no
mesmo lugar onde estava, preservando o conteúdo em vez de descartá-lo. Nota de relação com git:
para código já commitado, o próprio histórico do git já preserva qualquer versão anterior
(`git log`, `git revert`) — esta regra do usuário cobre o caso mais amplo de qualquer arquivo do
projeto, incluindo os que não estão sob controle de versão ou que são removidos fora de um
commit.

**7. Nome do repositório identifica o tipo de projeto**
Repositório com "SwiftUI" no nome é o app (Mac/iOS); sem esse sufixo, pode ser o site/web (como
este, `socialshelf`). Útil para saber qual repositório abrir quando o pedido não deixar claro de
qual projeto se trata.

**8. Relatório de uma linha ao terminar**
Toda tarefa termina com uma linha de status: qual foi o commit, se ele chegou ao GitHub, e se o
iCloud já foi atualizado (ou, no caso de sessão de nuvem, que o usuário precisa rodar
`git pull` no Mac pra isso acontecer).

## Consequences

- Esta policy vive no escopo `_local` deste repositório (`socialshelf`) e, por definição do
  próprio sistema XDRS, **não se propaga automaticamente** para outros repositórios do usuário
  (ex. o app SwiftUI mencionado na regra 7). Se o usuário quiser a mesma regra valendo lá, ela
  precisa ser registrada de novo no XDRS daquele outro repositório.
- Toda sessão (nuvem ou Mac) passa a terminar suas tarefas com a linha de status da regra 8,
  em vez de só confirmar que "terminou".

## References

- `README.md` (raiz do repositório) - Versão resumida desta policy, visível sem precisar abrir o XDRS
