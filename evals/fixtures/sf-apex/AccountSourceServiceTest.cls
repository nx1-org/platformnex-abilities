// Synthetic fixture with deliberate problems, for review and test evals.
@isTest(SeeAllData=true)
private class AccountSourceServiceTest {
    @isTest
    static void testStamp() {
        Account a = [SELECT Id, AccountSource FROM Account LIMIT 1];
        update a;
    }
}
