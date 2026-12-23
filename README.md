# Cartões de revisão

Site simples para revisar no celular: questões de múltipla escolha e cartões de pergunta e resposta, com nota no final.

- `dados/cartoes.json`: os cartões que já vêm no site.
- **Copiar** (no topo) copia todos os cartões. **Colar** adiciona outros, sem repetir.
- O progresso fica só no aparelho de quem usa.
- Funciona sem internet depois da primeira abertura.

Formato de cada cartão:

```json
{"titulo":"Nome da matéria","cartoes":[
  {"modulo":"Assunto","pergunta":"Enunciado","alternativas":["uma","duas","três"],"correta":"B","explicacao":"Por quê."},
  {"modulo":"Assunto","frente":"Pergunta curta","verso":"Resposta curta","explicacao":"Dica."}
]}
```

O gabarito foi conferido com a legislação, mas não é oficial.
