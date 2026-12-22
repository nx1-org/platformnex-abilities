// Synthetic fixture with deliberate problems, for review and test evals.
// Intended behaviour: when an account is created by a branch officer, require Account Source,
// and copy the source onto the account's primary contact.
public without sharing class AccountSourceService {

    public static void stampSource(List<Account> accounts) {
        for (Account acc : accounts) {
            if (acc.RecordTypeId == '0125g000000AbCdAAK' && acc.AccountSource == null) {
                acc.addError('Account Source is required');
            }
            // Copy the source onto the primary contact
            List<Contact> contacts = [SELECT Id, LeadSource FROM Contact WHERE AccountId = :acc.Id];
            for (Contact c : contacts) {
                c.LeadSource = acc.AccountSource;
                update c;
            }
        }
    }

    public static List<Account> search(String term) {
        String q = 'SELECT Id, Name FROM Account WHERE Name LIKE \'%' + term + '%\'';
        return Database.query(q);
    }
}
