package com.chronopulse.reports.controller;

import com.chronopulse.reports.dto.EmployeeRequest;
import com.chronopulse.reports.entity.Employee;
import com.chronopulse.reports.repository.EmployeeRepository;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/employees")
@PreAuthorize("hasRole('ADMIN')")
public class EmployeeController {
    private final EmployeeRepository repository;

    public EmployeeController(EmployeeRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<Employee> list() {
        return repository.findAll();
    }

    @PostMapping
    public Employee create(@Valid @RequestBody EmployeeRequest req) {
        Employee emp = new Employee();
        emp.setName(req.name().trim());
        emp.setEmail(req.email().trim().toLowerCase());
        emp.setActive(true);
        return repository.save(emp);
    }
}
