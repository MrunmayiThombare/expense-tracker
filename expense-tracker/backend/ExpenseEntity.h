#ifndef EXPENSE_ENTITY_H
#define EXPENSE_ENTITY_H

#include <string>

class ExpenseEntity
{
public:
    virtual std::string toCSV() const = 0;
    virtual ~ExpenseEntity() {}
};

#endif
