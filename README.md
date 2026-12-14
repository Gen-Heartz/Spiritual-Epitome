# Grimório do Mestre — Spiritual Epitome & Tabuleiro Tático

Aplicação unificada que integra o **Grimório do Mestre (`Spiritual-Epitome`)** ao **Tabuleiro Tático de Combate em Grid**.

## Módulos Integrados

1. **Menu Principal (`Grimório do Mestre`)**:
   - **Glossário**, **Fichas**, **Sistema**, **Tabuleiro** *(substituindo Construção)*, **Salvar** e **Carregar** (com atalhos numéricos `1`–`6`).
   - **Salvar / Carregar Unificado**: Exporta e importa arquivos `grimorio-*.json` 100% compatíveis com o formato `grimorio_mestre` do `Spiritual-Epitome`, preservando também a partida atual do Tabuleiro Tático e retratos customizados.

2. **Sistema de Fichas (`Spiritual-Epitome`)**:
   - Fluxos completos de **Criar Ficha**, **Editar Ficha** (com exclusão em dupla confirmação e envio direto ao Tabuleiro) e **Jogar** (1 ficha solo ou **2 fichas lado a lado em tela dividida** com salvamento automático).
   - Sete abas: **Identidade**, **Linhagem**, **Perícias**, **Campos**, **Combate**, **Magia** e **Inventário**. Recursos:
     - 18 perícias organizadas em 6 Tríades (`6 + Nível × 3` pontos).
     - **Circulação Mágica 2×2** (`X` Estamina, `O` Mana em pares horizontais, `Q` Vida em pares verticais).
     - **Slots Internos e Externos de Mana** desbloqueados automaticamente por `Integração` e `Canalização`.
     - **Alcance Circular e Direcional** (`180°` até `15°`, ou `0°` em reta com largura configurável).

3. **Sinergia Fichas ↔ Tabuleiro Tático**:
   - Qualquer ficha pode ser invocada no **Tabuleiro** com 1 clique, convertendo automaticamente:
     - **Vida**, **Deslocamento** (`2 + Atletismo × 1.5`), **Dano Físico** e **Agilidade de Combate** (com ordenação automática de Iniciativa).
     - **Arma Equipada** (`Curta`, `Média`, `Longa`, `Mágica` ou `Combate Corporal`) escalada por `Dano Arma + Manualidade × 3`.
     - **Canalização Espiritual**: ataques de **Projeção Direcional** (cones/feixes conforme o ângulo da ficha que acompanham o cursor do mouse), **Domínio Circular** e técnicas nomeadas nos **Slots de Mana**.
   - Sincronização em tempo real de **Vida**, **Estamina**, **Raciocínio** e **Mana** entre o Tabuleiro e a Ficha, além de edição rápida da Ficha em modal sem sair do combate.
   - Mantém suporte integral a NPCs/criaturas livres (`1×1` a `4×4`+), terrenos, Linha de Visão (Bresenham), movimentação BFS, Undo/Redo, orientação seguindo o mouse e área persistente do último ataque executado.

## Árvore de Linhagem

Abra **Fichas → Criar Ficha** ou edite um personagem existente e acesse a aba **Linhagem**. A aba **Identidade** só exibe a linhagem; o campo de texto **Tribo** continua sendo o clã ou a facção do personagem.

- Escolha Pungente, Erudita, Agraço, Desperta ou Espectro. A árvore passa a mostrar a energia inata escolhida e três ramos: **Faceta Material**, **Energia herdada** e **Faceta Efetiva**.
- Há **3 pontos de habilidade por nível**, incluindo o primeiro: no nível 1 são 3 pontos no total, no nível 2 são 6, e assim por diante. Esses pontos são independentes dos pontos de Perícia; o painel da árvore mostra total, gastos e disponíveis.
- Clique nos nós para consultar uma habilidade. Aprender uma técnica própria ou das Facetas custa **1 ponto**. As regras específicas da tribo aparecem no ramo herdado. A árvore não aplica bônus nem rolagens automaticamente.
- Em **Outras energias**, vincule uma energia externa a uma perícia com aval do mestre. Mesmo com vários vínculos, só é possível aprender **uma habilidade externa por personagem**, por **3 pontos da árvore**. Criar ou editar o vínculo não gasta pontos.
- Desmarcar uma habilidade devolve seu custo. Desvincular a energia da habilidade externa também desmarca essa habilidade e libera seus 3 pontos. Ao trocar de linhagem, as habilidades da antiga raiz ficam arquivadas sem custo enquanto ela estiver inativa; se a habilidade externa passar a pertencer à nova raiz, ela passa a ser uma habilidade própria de 1 ponto.
- No editor, use **Salvar Ficha**. Em **Jogar** e **Ficha Rápida**, vale o salvamento automático. Os registros acompanham os backups do Grimório. Backups da primeira versão da árvore mantêm a primeira habilidade externa que estava vinculada; as demais ficam arquivadas. Se uma ficha antiga ou uma redução de nível deixar o gasto acima do limite, as escolhas são preservadas, mas novas compras ficam bloqueadas até haver saldo.

## Caminhada e visão no Tabuleiro

- Dê um **clique duplo no personagem** ou use **Mover pelo Tabuleiro**. Ao escolher uma casa destacada, o personagem percorre a rota exibida no grid, casa por casa, respeitando o alcance, o terreno e as outras unidades. Os números mostram o custo acumulado para chegar a cada casa alcançável, mesmo com o zoom afastado.
- No modo **Exploração** (noite), a névoa segue a unidade que caminha e recalcula a área visível a cada casa. O alcance de visão e o bloqueio por paredes continuam valendo. Em repouso, a visão volta a usar o NPC ou a ficha selecionada (ou o primeiro posicionado). Monstros do Bestiário não revelam o mapa.
- Em **Exploração**, sem NPC nem ficha no grid, todo o mapa fica escuro, mesmo com intensidade reduzida, monstros em jogo ou unidades na reserva. A **Pré-visualização da névoa** no editor também fica escura sem referência de visão; desative-a para ver o terreno enquanto edita.
- Ao arrastar uma unidade que já está posicionada, o deslocamento continua livre: se houver uma rota transitável, ela é animada; se não houver, a unidade é só reposicionada, sem revelar um trajeto através da parede. Colocar uma unidade da reserva continua instantâneo.
- A rota concluída vale **uma ação** no histórico; escadas ligadas só são acionadas no destino. `Esc` cancela uma caminhada em curso. Com a preferência de movimento reduzido do sistema, a unidade vai direto ao destino.

## Pontos de spawn

Em **Glossário → Locais → Mapas → Spawn**, clique em **Adicionar ponto** e marque uma ou mais casas livres no grid. Dê nomes aos pontos e use a estrela **Padrão** para escolher qual será sugerido ao adicionar uma unidade ao mapa.

No Tabuleiro, escolha **Ponto de spawn** ao criar um personagem, invocar uma ficha ou posicionar uma unidade da reserva. Também é possível usar a **Primeira casa livre** ou arrastar a unidade manualmente. Se a casa escolhida estiver bloqueada, ocupada ou for pequena para a unidade, o Tabuleiro procura a área livre mais próxima. Se não houver espaço, a unidade fica na reserva. Os pontos pertencem ao mapa, não aos personagens.

## Tamanho dos monstros no grid

Em **Glossário → Monstros**, abra uma ficha e defina **Largura** e **Altura** em **Tamanho no grid** (1 a 6 quadrados por lado). A escolha é salva na criatura e usada em novas invocações e no povoamento de mapas. Editar Força ou Resistência não muda as dimensões. Fichas novas começam em 1×1; fichas antigas conservam o tamanho anterior ao serem carregadas.

## Povoamento do mapa: NPCs e monstros

1. No editor **Glossário → Locais → Mapas**, abra **Povoamento**. **NPCs** lista as **Fichas** salvas; **Monstros** lista o **Bestiário** do Glossário. Escolha uma unidade e clique em **Marcar no grid**.
2. Marque a posição inicial no mapa. Cada clique válido adiciona uma unidade; isso permite usar a mesma ficha ou monstro várias vezes. O editor respeita o tamanho da criatura, os obstáculos e as outras unidades iniciais. Use **Mover**, a lixeira ou **Concluir povoamento** conforme necessário.
3. Clique em **Tabuleiro** no editor para jogar no mapa preparado. Para começar uma sessão do zero, use **Partidas & JSON → Múltiplas Partidas → Mapa inicial da partida → Criar partida neste mapa**.

As unidades já entram com os atributos e ataques dos cadastros existentes. Um NPC é uma cópia de combate: sofrer dano nele não altera a Ficha de origem. As entradas são utilizadas uma vez por partida; voltar ao mapa ou recarregar não repõe vida, não duplica e não recria unidades excluídas. Mover ou remover uma entrada no editor não mexe numa unidade que já entrou em jogo.

Se uma posição inicial ficar bloqueada ou ocupada, o Tabuleiro tenta a área livre mais próxima. Se não houver espaço, mantém a unidade na reserva. Os mapas e seu povoamento acompanham o **backup completo do Grimório**, que inclui as Fichas e o Bestiário; mapas antigos continuam a funcionar sem povoamento.

## Água, buracos e ligações de queda

As ferramentas de água estão em **Glossário → Locais → Mapas**, junto aos demais terrenos, e no seletor **Água** da barra do **Tabuleiro**. Os custos abaixo são por passo reto; a regra de diagonais escolhida ainda vale.

| Nível | Como atravessar | Custo de movimento |
| --- | --- | --- |
| **1 · Rasa** | Caminhando | **2**, igual ao terreno difícil |
| **2 · Nado** | Nadando, sem teste adicional | **3** |
| **3 · Profunda** | Não pode entrar por movimento normal nem por arrasto | Bloqueada |

- Em **Terrenos → Buraco**, pinte os quadrados que bloqueiam a caminhada e o arrasto sem bloquear a linha de visão, como **Água 3**.
- Para ligar **Água 3** ou um **Buraco** a outro mapa, use **Navegação → Ligar queda**, clique na casa desejada e selecione o mapa de destino. Clique em **Escolher casa de chegada**, marque uma casa no grid do destino e confirme. Cada casa de queda tem sua própria ligação de ida, sem escada de retorno automática.
- No **Tabuleiro**, selecione a unidade, use **Água → Registrar queda** ou **Buraco → Registrar queda** e clique na casa correspondente. Se estiver ligada, a unidade chega à casa marcada. Se não couber ali, chega à área livre mais próxima; se não houver espaço no destino, a queda não muda o mapa. Sem ligação, a unidade cai no mapa atual e gasta **todo o deslocamento** para sair para uma única casa adjacente válida.
- Uma ligação sem casa marcada (inclusive dos backups antigos) usa o **spawn padrão do destino**, se definido, ou procura uma casa livre. Se o destino for editado e a casa marcada deixar de ser válida, o editor permite trocá-la.
- Os terrenos, pontos de spawn e ligações com suas coordenadas ficam guardados nos mapas e no **backup completo do Grimório**. As ligações são removidas ao apagar ou trocar o terreno da casa de origem.

## Scripts

```bash
npm install
npm run dev      # Servidor de desenvolvimento em 0.0.0.0:5173
npm test         # Testes unitários (Vitest)
npm run build    # Build de produção
```
