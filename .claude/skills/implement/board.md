# Move a ticket on the board

`gh project` doesn't work with the developer's login. Use these commands instead. They work in PowerShell and in Git Bash.

1. Find the card. Replace `btg_infra` and `10` with the repository and the number of the ticket. It prints the id of the card and its current column.

   ```bash
   gh api graphql -F o=Radjquit -F r=btg_infra -F n=10 -F f=Status -f query='query($o:String!,$r:String!,$n:Int!,$f:String!){repository(owner:$o,name:$r){issue(number:$n){projectItems(first:10){nodes{id project{number} fieldValueByName(name:$f){... on ProjectV2ItemFieldSingleSelectValue{name}}}}}}}' --jq '.data.repository.issue.projectItems.nodes[] | select(.project.number==4) | [.id,.fieldValueByName.name] | @tsv'
   ```

2. Move it. Replace `CARD_ID` with the id of the card, and `COLUMN_ID` with the id of the column. Keep `-f`: `-F` would turn some ids into numbers.

   ```bash
   gh api graphql -f p=PVT_kwHOCF2gts4BwaXW -f i=CARD_ID -f f=PVTSSF_lAHOCF2gts4BwaXWzhuWyDM -f c=COLUMN_ID -f query='mutation($p:ID!,$i:ID!,$f:ID!,$c:String!){updateProjectV2ItemFieldValue(input:{projectId:$p,itemId:$i,fieldId:$f,value:{singleSelectOptionId:$c}}){projectV2Item{id}}}'
   ```

3. Run the first command again to check the column.

| Column | Id |
|---|---|
| Backlog | `f75ad846` |
| Ready | `61e4505c` |
| In progress | `47fc9ee4` |
| In review | `df73e18b` |

"Done (main merge)" and "Previous Release" are filled by the merge and the release: don't move a ticket there.
